"""Kutumb translation agent. One job per call. Run: uv run agent.py dev"""

import asyncio
import contextlib
import json
import logging
from collections.abc import AsyncIterator
from pathlib import Path

from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import AgentServer, AutoSubscribe, JobContext, cli
from sarvamai import AsyncSarvamAI

from pipeline import SpeakerPipeline
from sarvam import LANGUAGES, STT_RATE, TTS_RATE, make_client

load_dotenv(Path(__file__).parent / ".env")
log = logging.getLogger("kutumb.agent")

server = AgentServer()


def bubble_of(participant: rtc.Participant) -> str | None:
    """The participant's language, or None while they wait to be placed."""
    lang = participant.attributes.get("bubble")
    return lang if lang in LANGUAGES else None


def load_voice(user_id: str) -> str | None:
    # shortcut: voice ids come from a local file that probe.py writes, until the voices table exists.
    path = Path(__file__).parent / "voices.json"
    return json.loads(path.read_text()).get(user_id) if path.exists() else None


class Call:
    """The pipeline's view of a LiveKit room."""

    def __init__(self, room: rtc.Room, client: AsyncSarvamAI):
        self._room, self._client = room, client
        self._outputs: dict[tuple[str, str], rtc.AudioSource] = {}
        self._speakers: dict[str, tuple[SpeakerPipeline, asyncio.Task]] = {}
        self._tasks: set[asyncio.Task] = set()

    # What the pipeline calls

    def _people(self) -> list[rtc.RemoteParticipant]:
        return [
            p for p in self._room.remote_participants.values()
            if p.kind == rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD
        ]

    def bubbles(self) -> set[str]:
        return {lang for p in self._people() if (lang := bubble_of(p))}

    async def send_transcript(self, speaker: str, utterance: str, lang: str, text: str, original: bool) -> None:
        # The waiting area hears original audio, so it reads original text.
        readers = [p.identity for p in self._people() if bubble_of(p) == lang or (original and bubble_of(p) is None)]
        if readers:  # an empty list would mean everyone
            message = {"utteranceId": utterance, "speakerId": speaker, "lang": lang, "text": text}
            await self._room.local_participant.publish_data(
                json.dumps(message), topic="transcript", destination_identities=readers
            )

    async def send_status(self, speaker: str, state: str) -> None:
        message = {"speakerId": speaker, "state": state}
        await self._room.local_participant.publish_data(json.dumps(message), topic="status")

    async def play(self, speaker: str, lang: str, audio: AsyncIterator[bytes]) -> None:
        source = self._outputs.get((speaker, lang))
        if source is None:
            source = rtc.AudioSource(TTS_RATE, 1)
            track = rtc.LocalAudioTrack.create_audio_track(f"tr:{speaker}:{lang}", source)
            publication = await self._room.local_participant.publish_track(track)
            self._outputs[speaker, lang] = source
            # Until someone subscribes, audio goes nowhere and the first words are lost.
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(publication.wait_for_subscription(), 2)
        odd = b""  # network chunks can split a 16-bit sample
        async for chunk in audio:
            pcm = odd + chunk
            cut = len(pcm) - len(pcm) % 2
            pcm, odd = pcm[:cut], pcm[cut:]
            for start in range(0, len(pcm), TTS_RATE // 5):  # 100 ms
                piece = pcm[start : start + TTS_RATE // 5]
                await source.capture_frame(rtc.AudioFrame(piece, TTS_RATE, 1, len(piece) // 2))
        await source.wait_for_playout()

    # What LiveKit calls

    def watch(self) -> None:
        self._room.on("track_subscribed", lambda track, _, person: self._start(track, person))
        self._room.on("track_unsubscribed", lambda _track, _, person: self._spawn(self._stop(person.identity)))
        self._room.on("participant_attributes_changed", self._attributes_changed)
        for person in self._people():
            for publication in person.track_publications.values():
                if publication.track:
                    self._start(publication.track, person)

    def _start(self, track: rtc.Track, person: rtc.RemoteParticipant) -> None:
        lang = bubble_of(person)
        if track.kind != rtc.TrackKind.KIND_AUDIO or person.identity in self._speakers:
            return
        if lang is None or person.kind != rtc.ParticipantKind.PARTICIPANT_KIND_STANDARD:
            return
        voice_id = load_voice(person.identity)
        if voice_id is None:
            log.warning("%s has no cloned voice, using a stock one", person.identity)
        pipeline = SpeakerPipeline(self._client, self, person.identity, lang, voice_id)
        self._speakers[person.identity] = pipeline, asyncio.create_task(self._listen(track, pipeline))

    async def _listen(self, track: rtc.Track, pipeline: SpeakerPipeline) -> None:
        # Holds 5 s, enough to keep the first words while speech to text connects.
        stream = rtc.AudioStream(track, sample_rate=STT_RATE, num_channels=1, frame_size_ms=100, capacity=50)

        async def next_audio() -> bytes:
            return bytes((await stream.__anext__()).frame.data)

        try:
            await pipeline.stt.run(next_audio)
        finally:
            await stream.aclose()

    def _attributes_changed(self, changed: dict[str, str], person: rtc.Participant) -> None:
        lang = bubble_of(person)
        if "bubble" not in changed or lang is None:
            return
        if person.identity in self._speakers:
            self._spawn(self._speakers[person.identity][0].set_language(lang))
        elif isinstance(person, rtc.RemoteParticipant):  # their mic may have arrived before their bubble
            for publication in person.track_publications.values():
                if publication.track:
                    self._start(publication.track, person)

    async def _stop(self, identity: str) -> None:
        pipeline, listening = self._speakers.pop(identity, (None, None))
        if pipeline:
            listening.cancel()
            await asyncio.gather(listening, return_exceptions=True)
            await pipeline.close()

    async def close(self) -> None:
        for identity in list(self._speakers):
            await self._stop(identity)

    def _spawn(self, coroutine) -> None:
        task = asyncio.create_task(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)


@server.rtc_session(agent_name="kutumb")
async def entrypoint(ctx: JobContext) -> None:
    call = Call(ctx.room, make_client())
    ctx.add_shutdown_callback(call.close)
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)
    call.watch()


if __name__ == "__main__":
    cli.run_app(server)
