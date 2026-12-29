"""Everything that talks to Sarvam: speech to text, translation, cloned speech."""

import certs  # noqa: F401, I001  must come first

import asyncio
import base64
import logging
import os
import time
from collections.abc import AsyncIterator, Awaitable, Callable

import httpx
from sarvamai import (
    AsyncSarvamAI,
    AudioOutput,
    ErrorResponse,
    EventResponse,
    RealtimeAudioInput,
    RealtimeConfigUpdate,
    RealtimePing,
)
from sarvamai.core.api_error import ApiError
from sarvamai.types.flush_signal import FlushSignal
from sarvamai.types.voice_cloning_configure_connection import VoiceCloningConfigureConnection
from sarvamai.types.voice_cloning_configure_connection_data import VoiceCloningConfigureConnectionData
from sarvamai.types.voice_cloning_send_text import VoiceCloningSendText
from sarvamai.types.voice_cloning_send_text_data import VoiceCloningSendTextData

log = logging.getLogger("kutumb.sarvam")

# The 12 languages voice cloning supports.
LANGUAGES = frozenset(
    ["en-IN", "hi-IN", "mr-IN", "bn-IN", "ta-IN", "te-IN", "kn-IN", "ml-IN", "gu-IN", "pa-IN", "od-IN", "as-IN"]
)
STT_RATE = 16000
TTS_RATE = 24000
SILENCE_MS = 400  # 300 split sentences in testing
PING_SECONDS = 20
RECV_TIMEOUT = 10
FIRST_AUDIO_TIMEOUT = 3  # normally under 0.6 s, but a socket sometimes goes silent without an error

_connect_gate = asyncio.Lock()


def make_client() -> AsyncSarvamAI:
    # The SDK reads SARVAM_API_KEY when it is imported, which is before .env is loaded.
    # By default idle connections close after 5 s, so most sentences would pay to reconnect.
    http = httpx.AsyncClient(timeout=60, limits=httpx.Limits(keepalive_expiry=300))
    return AsyncSarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"], httpx_client=http)


async def _space_connections() -> None:
    """Sarvam rejects bursts of new WebSockets."""
    async with _connect_gate:
        await asyncio.sleep(0.3)


def stt_code(lang: str) -> str:
    return "or-IN" if lang == "od-IN" else lang


def translate_model(source: str, target: str) -> dict[str, str]:
    # Mayura has the everyday register families use, but no Assamese.
    if "as-IN" in (source, target):
        return {"model": "sarvam-translate:v1", "mode": "formal"}
    return {"model": "mayura:v1", "mode": "modern-colloquial"}


async def translate(client: AsyncSarvamAI, text: str, source: str, target: str) -> str:
    # The SDK retries 408, 429 and 5xx itself.
    response = await client.text.translate(
        input=text,
        source_language_code=source,
        target_language_code=target,
        request_options={"timeout_in_seconds": 8, "max_retries": 1},
        **translate_model(source, target),
    )
    return response.translated_text


async def stock_voice(client: AsyncSarvamAI, text: str, lang: str) -> AsyncIterator[bytes]:
    async for chunk in client.text_to_speech.convert_stream(
        text=text,
        language_code=lang,
        model="bulbul:v4-flash",
        output_audio_codec="linear16",
        speech_sample_rate=TTS_RATE,
    ):
        yield chunk


class CloneVoice:
    """One speaker's cloned voice in one language, over a reused socket. Not for concurrent use."""

    def __init__(self, client: AsyncSarvamAI, voice_id: str, lang: str):
        self._client, self._voice_id, self._lang = client, voice_id, lang
        self._context = self._ws = None

    async def warm_up(self) -> None:
        """Connects early so the first sentence doesn't wait. Must finish before say() is called."""
        try:
            await self._open()
        except Exception as error:
            log.warning("could not connect early: %s", error)
            await self.close()

    async def _open(self) -> None:
        await _space_connections()
        context = self._client.voice_cloning_streaming.connect(send_completion_event="true")
        self._ws = await context.__aenter__()
        self._context = context
        await self._ws.configure(
            VoiceCloningConfigureConnection(
                data=VoiceCloningConfigureConnectionData(
                    voice_id=self._voice_id,
                    target_language_code=self._lang,
                    output_audio_codec="linear16",
                    speech_sample_rate=TTS_RATE,
                )
            )
        )

    async def close(self) -> None:
        context, self._context, self._ws = self._context, None, None
        if context:
            try:
                await context.__aexit__(None, None, None)
            except Exception:
                log.debug("clone socket was already gone", exc_info=True)

    async def say(self, text: str) -> AsyncIterator[bytes]:
        """Yields PCM. A reused socket may have gone stale, so that case gets one fresh try."""
        reused = self._ws is not None
        started = False
        try:
            async for pcm in self._say(text):
                started = True
                yield pcm
        except Exception:
            if started or not reused:
                raise
            async for pcm in self._say(text):
                yield pcm

    async def _say(self, text: str) -> AsyncIterator[bytes]:
        finished = False
        timeout = FIRST_AUDIO_TIMEOUT
        try:
            if self._ws is None:
                await self._open()
            await self._ws.convert(VoiceCloningSendText(data=VoiceCloningSendTextData(text=text)))
            await self._ws.flush(FlushSignal())
            while True:
                message = await asyncio.wait_for(self._ws.recv(), timeout)
                if isinstance(message, AudioOutput):
                    timeout = RECV_TIMEOUT
                    yield base64.b64decode(message.data.audio)
                elif isinstance(message, ErrorResponse):
                    raise RuntimeError(f"voice cloning failed: {message.data.message}")
                elif isinstance(message, EventResponse):
                    finished = True
                    return
        finally:
            # Leftover audio on the socket would play as part of the next sentence.
            if not finished:
                await self.close()


class SpeechToText:
    """Streams one speaker's audio until it ends and reports each finished sentence, reconnecting as needed."""

    def __init__(self, client: AsyncSarvamAI, lang: str, on_final: Callable[[str], None]):
        self._client, self._lang, self._on_final = client, lang, on_final
        self._ws = None

    async def set_language(self, lang: str) -> None:
        self._lang = lang
        if self._ws:
            try:
                await self._ws.send_realtime_config_update(RealtimeConfigUpdate(language_code=stt_code(lang)))
            except Exception:
                log.debug("socket dropped; the reconnect will use the new language", exc_info=True)

    async def run(self, audio: Callable[[], Awaitable[bytes]]) -> None:
        delay = 1
        while True:
            opened = time.monotonic()
            lang = self._lang
            try:
                await _space_connections()
                async with self._client.speech_to_text_realtime_streaming.connect(
                    language_code=stt_code(lang),
                    model="saaras:v4",
                    stream_type="simulated",  # only finished sentences are used
                    endpointing="vad",
                    silence_duration_ms=str(SILENCE_MS),
                    encoding="linear16",
                    sample_rate=str(STT_RATE),
                ) as ws:
                    self._ws = ws
                    if lang != self._lang:  # moved while we were connecting
                        await self.set_language(self._lang)
                    await self._stream(ws, audio)
            except StopAsyncIteration:  # their microphone is gone, not the connection
                return
            except Exception as error:
                log.warning("speech to text dropped (%s), reconnecting in %ss", error, delay)
            finally:
                self._ws = None
            if time.monotonic() - opened > 30:
                delay = 1
            await asyncio.sleep(delay)
            delay = min(delay * 2, 15)

    async def _stream(self, ws, audio) -> None:
        async def send() -> None:
            while True:
                pcm = await audio()
                await ws.send_realtime_audio_input(RealtimeAudioInput(audio=base64.b64encode(pcm).decode()))

        async def ping() -> None:  # a muted mic sends nothing, and Sarvam hangs up after 60 s
            while True:
                await asyncio.sleep(PING_SECONDS)
                await ws.send_realtime_ping(RealtimePing())

        async def receive() -> None:
            async for message in ws:
                if message.event == "transcript.final" and message.text.strip():
                    self._on_final(message.text.strip())
                elif message.event == "error":
                    if message.is_fatal:
                        raise RuntimeError(f"{message.code}: {message.message}")
                    log.warning("speech to text: %s", message.message)
            raise ConnectionError("socket closed")

        tasks = [asyncio.create_task(job()) for job in (send, ping, receive)]
        try:
            done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_EXCEPTION)
            for task in done:
                task.result()
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


def is_out_of_quota(error: Exception) -> bool:
    return isinstance(error, ApiError) and error.status_code in (402, 429)
