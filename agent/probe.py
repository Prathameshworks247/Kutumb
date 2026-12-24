"""Phase 0: hear yourself in another language, and see how long each stage takes.

uv run probe.py samples/me.wav --user asha --from mr-IN --to en-IN hi-IN ta-IN

The WAV should be 10-15 s of one person who has agreed to be cloned. The voice is saved in
your Sarvam workspace; its id goes in voices.json under --user, and later runs reuse it.
Results are written next to the WAV.
"""

import argparse
import asyncio
import json
import subprocess
import time
import wave
from pathlib import Path

from dotenv import load_dotenv
from sarvamai import AsyncSarvamAI

import sarvam

HERE = Path(__file__).parent
# Without this, silence at the end of the recording counts as delay.
TRIM_END = "areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"


async def voice_for(client: AsyncSarvamAI, user: str, sample: Path, lang: str) -> str:
    path = HERE / "voices.json"
    voices = json.loads(path.read_text()) if path.exists() else {}
    if user not in voices:
        created = await client.voice_cloning.create_voice(
            file=(sample.name, sample.read_bytes(), "audio/wav"), name=f"kutumb-{user}", language=lang
        )
        voices[user] = created.data.voice_id
        path.write_text(json.dumps(voices, indent=2))
    return voices[user]


async def transcribe(client: AsyncSarvamAI, sample: Path, lang: str) -> tuple[str, float]:
    """Plays the file at real speed, as a call would, so the timing is honest."""
    pcm = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", sample, "-af", TRIM_END, "-f", "s16le", "-ac", "1", "-ar", str(sarvam.STT_RATE), "-"],
        check=True, capture_output=True,
    ).stdout
    chunk = sarvam.STT_RATE // 5  # 100 ms
    # Trailing silence lets Sarvam notice the sentence ended.
    chunks = [pcm[i : i + chunk] for i in range(0, len(pcm), chunk)] + [bytes(chunk)] * 30
    sentences: list[str] = []
    last_final = 0.0
    sent = 0
    speech_ended = 0.0

    def on_final(text: str) -> None:
        nonlocal last_final
        sentences.append(text)
        last_final = time.monotonic()

    finished = asyncio.Event()

    async def audio() -> bytes:
        nonlocal sent, speech_ended
        if sent == len(chunks):
            finished.set()
            await asyncio.Event().wait()
        if sent == len(chunks) - 30:
            speech_ended = time.monotonic()
        await asyncio.sleep(0.1)
        sent += 1
        return chunks[sent - 1]

    task = asyncio.create_task(sarvam.SpeechToText(client, lang, on_final).run(audio))
    try:
        await asyncio.wait_for(finished.wait(), len(chunks) * 0.1 + 30)
        await asyncio.sleep(2)
    finally:
        task.cancel()
    return " ".join(sentences), last_final - speech_ended


async def speak(client: AsyncSarvamAI, voice_id: str, text: str, source: str, lang: str, sample: Path) -> None:
    lines = [f"\n== {lang}"]
    start = time.monotonic()
    translation = await sarvam.translate(client, text, source, lang)
    lines.append(f"translation ({time.monotonic() - start:.2f}s): {translation}")
    if sarvam.translate_model(source, lang)["model"] != "sarvam-translate:v1":
        formal = await client.text.translate(
            input=text, source_language_code=source, target_language_code=lang, model="sarvam-translate:v1", mode="formal"
        )
        lines.append(f"formal model, to compare: {formal.translated_text}")

    voice = sarvam.CloneVoice(client, voice_id, lang)
    # The second pass reuses the socket, which is what most sentences in a call get.
    for attempt in ("new socket", "reused socket"):
        start, first, pcm = time.monotonic(), 0.0, b""
        async for part in voice.say(translation):
            first = first or time.monotonic() - start
            pcm += part
        lines.append(
            f"voice, {attempt}: first audio {first:.2f}s, all {time.monotonic() - start:.2f}s, "
            f"plays for {len(pcm) / 2 / sarvam.TTS_RATE:.1f}s"
        )
    await voice.close()
    out = sample.with_name(f"{sample.stem}.{lang}.wav")
    with wave.open(str(out), "wb") as file:
        file.setparams((1, 2, sarvam.TTS_RATE, 0, "NONE", ""))
        file.writeframes(pcm)
    lines.append(f"saved {out}")
    print("\n".join(lines), flush=True)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("sample", type=Path)
    parser.add_argument("--user", required=True)
    parser.add_argument("--from", dest="source", required=True, choices=sorted(sarvam.LANGUAGES))
    parser.add_argument("--to", nargs="+", required=True, choices=sorted(sarvam.LANGUAGES))
    args = parser.parse_args()
    load_dotenv(HERE / ".env")
    client = sarvam.make_client()

    voice_id = await voice_for(client, args.user, args.sample, args.source)
    text, stt_seconds = await transcribe(client, args.sample, args.source)
    if not text:
        raise SystemExit("Sarvam heard no speech in that file.")
    print(f"heard ({args.source}, {stt_seconds:.2f}s after speech ended): {text}", flush=True)

    await asyncio.gather(*(speak(client, voice_id, text, args.source, lang, args.sample) for lang in args.to))


if __name__ == "__main__":
    asyncio.run(main())
