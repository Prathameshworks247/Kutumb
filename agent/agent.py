"""Kutumb translation agent. One job per call. Run: uv run agent.py dev"""

import certs  # noqa: F401, I001  must come first

import asyncio
import contextlib
import json
import logging
import os
from collections.abc import AsyncIterator
from pathlib import Path

import httpx
from dotenv import load_dotenv
from livekit import rtc
from livekit.agents import AgentServer, AutoSubscribe, JobContext, cli
from sarvamai import AsyncSarvamAI

from pipeline import SpeakerPipeline
from sarvam import LANGUAGES, STT_RATE, TTS_RATE, make_client

load_dotenv(Path(__file__).parent / ".env")
log = logging.getLogger("kutumb.agent")

# Sarvam sends speech barely faster than it plays, so hold 150 ms back to cover hiccups.
HEAD_START = int(TTS_RATE * 2 * 0.15)

server = AgentServer()


def bubble_of(participant: rtc.Participant) -> str | None:
    """The participant's language, or None while they wait to be placed."""
    lang = participant.attributes.get("bubble")
    return lang if lang in LANGUAGES else None


async def load_voice(user_id: str) -> str | None:
    """The speaker's cloned voice. None if it can't be read, and then a stock voice speaks for them."""
    try:
        key = os.environ["SUPABASE_SECRET_KEY"]
        async with httpx.AsyncClient(timeout=3, transport=httpx.AsyncHTTPTransport(retries=2)) as http:
            response = await http.get(
                f"{os.environ['SUPABASE_URL']}/rest/v1/voices",
                params={"select": "voice_id", "user_id": f"eq.{user_id}"},
                headers={"apikey": key, "authorization": f"Bearer {key}"},
            )
        response.raise_for_status()
        rows = response.json()
    except Exception as error:
        log.error("could not read %s's voice: %r", user_id, error)
        return None
    if not rows:
        log.warning("%s has no cloned voice", user_id)
    return rows[0]["voice_id"] if rows else None


class Call:
    """The pipeline's view of a LiveKit room."""

    def __init__(self, room: rtc.Room, client: AsyncSarvamAI):
        self._room, self._client = room, client
        self._outputs: dict[tuple[str, str], rtc.AudioSource] = {}
        self._speakers: dict[str, asyncio.Task] = {}
        self._pipelines: dict[str, SpeakerPipeline] = {}  # missing while a speaker's voice loads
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

    async def open_track(self, speaker: str, lang: str) -> None:
        if (speaker, lang) in self._outputs:
            return
        source = rtc.AudioSource(TTS_RATE, 1)
        track = rtc.LocalAudioTrack.create_audio_track(f"tr:{speaker}:{lang}", source)
        publication = await self._room.local_participant.publish_track(track)
        self._outputs[speaker, lang] = source
        # Until someone subscribes, audio goes nowhere and the first words are lost.
        with contextlib.suppress(asyncio.TimeoutError):
            await asyncio.wait_for(publication.wait_for_subscription(), 2)

    async def play(self, speaker: str, lang: str, audio: AsyncIterator[bytes]) -> None:
        await self.open_track(speaker, lang)
        source = self._outputs[speaker, lang]
        held, started = b"", False
        async for chunk in audio:
            held += chunk
            if not started and len(held) < HEAD_START:
                continue
            started = True
            cut = len(held) - len(held) % 2  # network chunks can split a 16-bit sample
            await self._push(source, held[:cut])
            held = held[cut:]
        await self._push(source, held[: len(held) - len(held) % 2])
        await source.wait_for_playout()

    @staticmethod
    async def _push(source: rtc.AudioSource, pcm: bytes) -> None:
        for start in range(0, len(pcm), TTS_RATE // 5):  # 100 ms
            piece = pcm[start : start + TTS_RATE // 5]
            await source.capture_frame(rtc.AudioFrame(piece, TTS_RATE, 1, len(piece) // 2))

    # What LiveKit calls

    def watch(self) -> None:
        self._room.on("track_subscribed", lambda track, _, person: self._start(track, person))
        self._room.on("track_unsubscribed", lambda _track, _, person: self._spawn(self._stop(person.identity)))
        self._room.on("participant_attributes_changed", self._attributes_changed)
        self._room.on("participant_connected", lambda _: self._prepare())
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
        self._speakers[person.identity] = asyncio.create_task(self._listen(track, person, lang))

    def _prepare(self) -> None:
        for pipeline in self._pipelines.values():
            pipeline.prepare()

    async def _listen(self, track: rtc.Track, person: rtc.RemoteParticipant, lang: str) -> None:
        # Holds 5 s, enough to keep the first words while their voice loads and speech to text connects.
        stream = rtc.AudioStream(track, sample_rate=STT_RATE, num_channels=1, frame_size_ms=100, capacity=50)

        async def next_audio() -> bytes:
            return bytes((await stream.__anext__()).frame.data)

        pipeline = None
        try:
            voice_id = await load_voice(person.identity)
            # They may have been moved while it loaded.
            pipeline = SpeakerPipeline(self._client, self, person.identity, bubble_of(person) or lang, voice_id)
            self._pipelines[person.identity] = pipeline
            self._prepare()
            await pipeline.stt.run(next_audio)
        finally:
            self._pipelines.pop(person.identity, None)
            await stream.aclose()
            if pipeline:
                await pipeline.close()

    def _attributes_changed(self, changed: dict[str, str], person: rtc.Participant) -> None:
        lang = bubble_of(person)
        if "bubble" not in changed or lang is None:
            return
        if person.identity in self._speakers:
            if pipeline := self._pipelines.get(person.identity):
                self._spawn(self._move(pipeline, lang))
        elif isinstance(person, rtc.RemoteParticipant):  # their mic may have arrived before their bubble
            for publication in person.track_publications.values():
                if publication.track:
                    self._start(publication.track, person)
        self._prepare()

    async def _move(self, pipeline: SpeakerPipeline, lang: str) -> None:
        await pipeline.set_language(lang)
        self._prepare()

    async def _stop(self, identity: str) -> None:
        if listening := self._speakers.pop(identity, None):
            listening.cancel()
            await asyncio.gather(listening, return_exceptions=True)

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
