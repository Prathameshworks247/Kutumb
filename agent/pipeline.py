"""One speaker's sentences, fanned out to every other language bubble in the call."""

import asyncio
import logging
import time
import uuid
from collections import deque
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass, field
from typing import Protocol

import sarvam

log = logging.getLogger("kutumb.pipeline")

MAX_BACKLOG = 3  # sentences waiting per language before the oldest loses its audio


class Room(Protocol):
    """What the pipeline needs from the call. agent.py implements it on LiveKit."""

    def bubbles(self) -> set[str]:
        """Languages that have someone in them right now."""

    async def send_transcript(self, speaker: str, utterance: str, lang: str, text: str, original: bool) -> None: ...

    async def send_status(self, speaker: str, state: str) -> None: ...

    async def open_track(self, speaker: str, lang: str) -> None: ...

    async def play(self, speaker: str, lang: str, audio: AsyncIterator[bytes]) -> None: ...


@dataclass
class Sentence:
    text: str
    source: str
    translation: asyncio.Task[str]
    id: str
    spoken_at: float
    silent: bool = False


@dataclass
class Lane:
    """Sentences for one language, played strictly in the order they were spoken."""

    voice: sarvam.CloneVoice | None
    waiting: deque[Sentence] = field(default_factory=deque)
    wake: asyncio.Event = field(default_factory=asyncio.Event)
    task: asyncio.Task | None = None


class SpeakerPipeline:
    def __init__(self, client, room: Room, speaker: str, lang: str, voice_id: str | None):
        self._client, self._room, self._speaker = client, room, speaker
        self._lang, self._voice_id = lang, voice_id
        self._lanes: dict[str, Lane] = {}
        self._tasks: set[asyncio.Task] = set()
        self._unfinished = 0
        self._paused = False
        self.stt = sarvam.SpeechToText(client, lang, self.on_sentence)

    async def set_language(self, lang: str) -> None:
        self._lang = lang
        await self.stt.set_language(lang)

    def on_sentence(self, text: str) -> None:
        sentence_id, now, source = uuid.uuid4().hex, time.monotonic(), self._lang
        self._spawn(self._room.send_transcript(self._speaker, sentence_id, source, text, True))
        for lang in self._room.bubbles() - {source}:
            translation = asyncio.create_task(sarvam.translate(self._client, text, source, lang))
            # Failures are handled when the lane awaits it; this stops "never retrieved" noise.
            translation.add_done_callback(lambda t: t.cancelled() or t.exception())
            self._enqueue(lang, Sentence(text, source, translation, sentence_id, now))

    def prepare(self) -> None:
        """Gets ready to speak to every bubble in the call, before anyone says anything."""
        for lang in self._room.bubbles() - {self._lang}:
            self._lane(lang)

    def _lane(self, lang: str) -> Lane:
        lane = self._lanes.get(lang)
        if lane is None:
            voice = sarvam.CloneVoice(self._client, self._voice_id, lang) if self._voice_id else None
            lane = self._lanes[lang] = Lane(voice)
            lane.task = asyncio.create_task(self._work(lang, lane))
        return lane

    def _enqueue(self, lang: str, sentence: Sentence) -> None:
        lane = self._lane(lang)
        lane.waiting.append(sentence)
        audible = [s for s in lane.waiting if not s.silent]
        if len(audible) > MAX_BACKLOG:
            audible[0].silent = True
        lane.wake.set()
        self._unfinished += 1
        if self._unfinished == 1:
            self._spawn(self._room.send_status(self._speaker, "translating"))

    async def _work(self, lang: str, lane: Lane) -> None:
        await asyncio.gather(
            self._room.open_track(self._speaker, lang),
            *([lane.voice.warm_up()] if lane.voice else []),
            return_exceptions=True,  # each is tried again when there is something to say
        )
        while True:
            while not lane.waiting:
                lane.wake.clear()
                await lane.wake.wait()
            sentence = lane.waiting.popleft()
            try:
                await self._deliver(lang, lane, sentence)
            except Exception:
                log.exception("lost a sentence from %s to %s", self._speaker, lang)
            self._unfinished -= 1
            if self._unfinished == 0 and not self._paused:  # "idle" would hide the paused banner
                self._spawn(self._room.send_status(self._speaker, "idle"))

    async def _deliver(self, lang: str, lane: Lane, sentence: Sentence) -> None:
        try:
            text = await sentence.translation
        except Exception as error:
            log.warning("translation to %s failed: %s", lang, error)
            await self._room.send_transcript(self._speaker, sentence.id, lang, sentence.text, False)
            if sarvam.is_out_of_quota(error):
                self._paused = True
                await self._room.send_status(self._speaker, "paused")
            return
        self._paused = False
        translated_at = time.monotonic()
        await self._room.send_transcript(self._speaker, sentence.id, lang, text, False)
        if sentence.silent or lang not in self._room.bubbles():
            return

        first_audio_at = None

        async def timed(audio: AsyncIterator[bytes]) -> AsyncIterator[bytes]:
            nonlocal first_audio_at
            async for pcm in audio:
                first_audio_at = first_audio_at or time.monotonic()
                yield pcm

        try:
            if lane.voice is None:
                raise RuntimeError("no cloned voice")
            await self._room.play(self._speaker, lang, timed(lane.voice.say(text)))
        except Exception as error:
            log.warning("cloned voice in %s failed: %s", lang, error)
            if first_audio_at or lang == "as-IN":  # half spoken, or no stock voice speaks it
                return
            await self._room.play(self._speaker, lang, timed(sarvam.stock_voice(self._client, text, lang)))
        if first_audio_at:
            log.info(
                "timing %s->%s translate=%.2fs first_audio=%.2fs",
                sentence.source, lang, translated_at - sentence.spoken_at, first_audio_at - sentence.spoken_at,
            )

    def _spawn(self, coroutine) -> None:
        task = asyncio.create_task(coroutine)
        self._tasks.add(task)
        task.add_done_callback(self._tasks.discard)

    async def close(self) -> None:
        tasks = [lane.task for lane in self._lanes.values()] + list(self._tasks)
        tasks += [s.translation for lane in self._lanes.values() for s in lane.waiting]
        for task in tasks:
            task.cancel()
        await asyncio.gather(*tasks, return_exceptions=True)
        for lane in self._lanes.values():
            if lane.voice:
                await lane.voice.close()
