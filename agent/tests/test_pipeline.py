import asyncio

import pytest

import sarvam
from pipeline import MAX_BACKLOG, SpeakerPipeline
from tests.fake_sarvam import FakeSarvam, until

LOUD, QUIET = b"\x00\x40" * 1600, bytes(3200)  # 100 ms each


class FakeRoom:
    def __init__(self, *bubbles):
        self.languages = set(bubbles)
        self.transcripts: list[tuple[str, str]] = []
        self.statuses: list[str] = []
        self.heard: list[tuple[str, int]] = []
        self.tracks: list[str] = []
        self.gate = asyncio.Event()
        self.gate.set()

    def bubbles(self):
        return self.languages

    async def send_transcript(self, speaker, utterance, lang, text, original):
        self.transcripts.append((lang, text))

    async def send_status(self, speaker, state):
        self.statuses.append(state)

    async def open_track(self, speaker, lang):
        self.tracks.append(lang)

    async def play(self, speaker, lang, audio):
        total = 0
        async for pcm in audio:
            total += len(pcm)
        await self.gate.wait()
        self.heard.append((lang, total))


@pytest.fixture
async def fake():
    server = FakeSarvam()
    server.sdk = await server.start()
    yield server
    await server.stop()


@pytest.fixture
async def start(fake):
    pipelines = []

    def make(room, lang="mr-IN", voice="svc-1"):
        pipelines.append(SpeakerPipeline(fake.sdk, room, "aai", lang, voice))
        return pipelines[-1]

    yield make
    for pipeline in pipelines:
        await pipeline.close()


async def test_translates_once_per_other_bubble(fake, start):
    room = FakeRoom("mr-IN", "en-IN", "hi-IN")
    start(room).on_sentence("namaskar")
    await until(lambda: len(room.heard) == 2)
    assert sorted(fake.spoken) == [("en-IN", "[en-IN] namaskar"), ("hi-IN", "[hi-IN] namaskar")]
    assert ("mr-IN", "namaskar") in room.transcripts
    await until(lambda: room.statuses == ["translating", "idle"])


async def test_connects_before_anyone_speaks_and_only_once(fake, start):
    room = FakeRoom("mr-IN", "en-IN")
    pipeline = start(room)
    pipeline.prepare()
    pipeline.prepare()
    await until(lambda: fake.clone_connections == 1 and room.tracks == ["en-IN"])
    pipeline.on_sentence("namaskar")
    await until(lambda: room.heard)
    assert fake.clone_connections == 1


async def test_one_language_call_costs_nothing(fake, start):
    room = FakeRoom("mr-IN")
    start(room).on_sentence("namaskar")
    await until(lambda: room.transcripts)
    await asyncio.sleep(0.05)
    assert fake.translations == [] and room.statuses == []


async def test_backlog_drops_oldest_audio_but_keeps_text_in_order(fake, start):
    room = FakeRoom("en-IN")
    room.gate.clear()
    pipeline = start(room)
    pipeline.on_sentence("0")
    await until(lambda: fake.spoken)  # 0 is now playing
    for n in range(1, MAX_BACKLOG + 3):
        pipeline.on_sentence(str(n))
    room.gate.set()
    await until(lambda: room.statuses == ["translating", "idle"])
    assert [text for _, text in fake.spoken] == [f"[en-IN] {n}" for n in (0, 3, 4, 5)]
    assert [t for lang, t in room.transcripts if lang == "en-IN"] == [f"[en-IN] {n}" for n in range(6)]
    assert fake.clone_connections == 1


async def test_stock_voice_when_clone_fails_before_speaking(fake, start):
    fake.fail_clone = "before"
    room = FakeRoom("en-IN")
    start(room).on_sentence("hello")
    await until(lambda: room.heard)
    assert fake.stock == [("en-IN", "[en-IN] hello")]


async def test_half_spoken_sentence_is_not_repeated(fake, start):
    fake.fail_clone = "during"
    room = FakeRoom("en-IN")
    start(room).on_sentence("hello")
    await until(lambda: "idle" in room.statuses)
    assert fake.stock == [] and len(fake.spoken) == 1


async def test_no_stock_voice_for_assamese(fake, start):
    fake.fail_clone = "before"
    room = FakeRoom("as-IN")
    start(room).on_sentence("hello")
    await until(lambda: "idle" in room.statuses)
    assert fake.stock == [] and ("as-IN", "[as-IN] hello") in room.transcripts


async def test_failed_translation_shows_original_and_reports_quota(fake, start):
    fake.fail_translate = 402
    room = FakeRoom("en-IN")
    pipeline = start(room)
    pipeline.on_sentence("namaskar")
    await until(lambda: "paused" in room.statuses)
    await asyncio.sleep(0.05)
    assert ("en-IN", "namaskar") in room.transcripts and room.heard == []
    assert room.statuses[-1] == "paused"

    fake.fail_translate = None
    pipeline.on_sentence("kasa aahes")
    await until(lambda: room.statuses[-1] == "idle")


async def test_stale_clone_socket_is_replaced(fake, start):
    room = FakeRoom("en-IN")
    pipeline = start(room)
    pipeline.on_sentence("one")
    await until(lambda: len(room.heard) == 1)
    await fake.clone_sockets[0].close()
    pipeline.on_sentence("two")
    await until(lambda: len(room.heard) == 2)
    assert fake.stock == [] and fake.clone_connections == 2


async def test_silent_clone_socket_is_replaced_quickly(fake, start, monkeypatch):
    monkeypatch.setattr(sarvam, "FIRST_AUDIO_TIMEOUT", 0.1)
    fake.fail_clone = "silent"
    room = FakeRoom("en-IN")
    start(room).on_sentence("one")
    await until(lambda: len(room.heard) == 1, 4)  # well before RECV_TIMEOUT
    assert fake.stock == [] and fake.clone_connections == 2


async def listen(fake, lang, frames):
    heard = []
    queue = asyncio.Queue()
    for frame in frames:
        queue.put_nowait(frame)
    stt = sarvam.SpeechToText(fake.sdk, lang, heard.append)
    return heard, queue, stt, asyncio.create_task(stt.run(queue.get))


async def test_speech_to_text_survives_a_dropped_socket(fake):
    fake.drop_stt_after_final = True
    heard, queue, _, task = await listen(fake, "od-IN", [LOUD, QUIET, QUIET, QUIET])
    await until(lambda: len(fake.stt_languages) == 2)
    for frame in (LOUD, LOUD, QUIET, QUIET, QUIET):
        queue.put_nowait(frame)
    await until(lambda: len(heard) == 2)
    task.cancel()
    assert fake.stt_languages == ["or-IN", "or-IN"]


async def test_speech_to_text_stops_when_the_microphone_is_gone(fake):
    async def ended():
        raise StopAsyncIteration

    await asyncio.wait_for(sarvam.SpeechToText(fake.sdk, "hi-IN", print).run(ended), 3)
    assert len(fake.stt_languages) == 1


async def test_moving_bubble_changes_the_language_heard(fake):
    _, _, stt, task = await listen(fake, "mr-IN", [])
    await until(lambda: fake.stt_languages)
    await asyncio.sleep(0.05)
    await stt.set_language("od-IN")
    await until(lambda: fake.language_updates == ["or-IN"])
    task.cancel()


def test_assamese_uses_the_only_model_that_speaks_it():
    assert sarvam.translate_model("mr-IN", "ta-IN")["model"] == "mayura:v1"
    assert sarvam.translate_model("as-IN", "ta-IN")["model"] == "sarvam-translate:v1"


def test_key_loaded_after_import_is_used(monkeypatch):
    monkeypatch.setenv("SARVAM_API_KEY", "from-dotenv")
    headers = sarvam.make_client()._client_wrapper.get_headers()
    assert "from-dotenv" in headers.values()
