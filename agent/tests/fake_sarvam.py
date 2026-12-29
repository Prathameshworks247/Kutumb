"""A local stand-in for the Sarvam endpoints the agent uses, speaking the same protocol."""

import array
import asyncio
import base64
import json

from aiohttp import web
from sarvamai import AsyncSarvamAI
from sarvamai.environment import SarvamAIEnvironment

HALF_SECOND = (b"\x00\x20" * 30 + b"\x00\xe0" * 30) * 200  # a 400 Hz tone


class FakeSarvam:
    def __init__(self):
        self.translations: list[dict] = []
        self.spoken: list[tuple[str, str]] = []  # language, text
        self.stock: list[tuple[str, str]] = []
        self.stt_languages: list[str] = []
        self.language_updates: list[str] = []
        self.clone_connections = 0
        self.fail_translate = 0  # HTTP status to return, 0 for success
        self.fail_clone = ""  # "before" or "during" the audio, or "silent" on the first socket
        self.drop_stt_after_final = False
        self.clone_sockets: list[web.WebSocketResponse] = []

    async def start(self) -> AsyncSarvamAI:
        app = web.Application()
        app.router.add_post("/translate", self._translate)
        app.router.add_post("/text-to-speech/stream", self._stock)
        app.router.add_get("/voices/clone/ws", self._clone)
        app.router.add_get("/speech-to-text-realtime/ws", self._stt)
        self._runner = web.AppRunner(app, shutdown_timeout=0.1)
        await self._runner.setup()
        site = web.TCPSite(self._runner, "127.0.0.1", 0)
        await site.start()
        self.port = site._server.sockets[0].getsockname()[1]
        return self.client(self.port)

    @staticmethod
    def client(port: int) -> AsyncSarvamAI:
        http, ws = f"http://127.0.0.1:{port}", f"ws://127.0.0.1:{port}"
        return AsyncSarvamAI(
            api_subscription_key="fake", environment=SarvamAIEnvironment(base=http, creative=http, production=ws)
        )

    async def stop(self) -> None:
        await self._runner.cleanup()

    async def _translate(self, request: web.Request) -> web.Response:
        body = await request.json()
        self.translations.append(body)
        if self.fail_translate:
            return web.json_response({"error": {"message": "no"}}, status=self.fail_translate)
        text = f"[{body['target_language_code']}] {body['input']}"
        return web.json_response(
            {"request_id": "r", "translated_text": text, "source_language_code": body["source_language_code"]}
        )

    async def _stock(self, request: web.Request) -> web.Response:
        body = await request.json()
        self.stock.append((body["language_code"], body["text"]))
        return web.Response(body=HALF_SECOND)

    async def _clone(self, request: web.Request) -> web.WebSocketResponse:
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        self.clone_connections += 1
        self.clone_sockets.append(ws)
        lang = text = ""
        async for raw in ws:
            message = json.loads(raw.data)
            if message["type"] == "config":
                lang = message["data"]["target_language_code"]
            elif message["type"] == "text":
                text += message["data"]["text"]
            elif message["type"] == "flush":
                if self.fail_clone == "before":
                    await ws.send_json({"type": "error", "data": {"message": "no", "code": 500}})
                    continue
                if self.fail_clone == "silent" and ws is self.clone_sockets[0]:
                    continue
                self.spoken.append((lang, text))
                text = ""
                audio = {"audio": base64.b64encode(HALF_SECOND).decode(), "content_type": "audio/raw"}
                await ws.send_json({"type": "audio", "data": audio})
                if self.fail_clone == "during":
                    await ws.close()
                    break
                await ws.send_json({"type": "event", "data": {"event_type": "final"}})
        return ws

    async def _stt(self, request: web.Request) -> web.WebSocketResponse:
        """Ends a sentence after 300 ms of quiet."""
        ws = web.WebSocketResponse()
        await ws.prepare(request)
        self.stt_languages.append(request.query["language_code"])
        talking, quiet, count = False, 0, 0
        async for raw in ws:
            message = json.loads(raw.data)
            if message["event"] == "config.update":
                self.language_updates.append(message["language_code"])
            if message["event"] != "audio_input":
                continue
            samples = array.array("h", base64.b64decode(message["audio"]))
            if max(samples, default=0) > 500:
                talking, quiet = True, 0
            elif talking:
                quiet += len(samples)
                if quiet >= 4800:
                    talking = False
                    count += 1
                    await ws.send_json({"event": "transcript.final", "utterance_idx": count, "text": f"sentence {count}"})
                    if self.drop_stt_after_final:
                        await ws.close()
                        break
        return ws


async def until(condition, seconds: float = 5) -> None:
    async with asyncio.timeout(seconds):
        while not condition():
            await asyncio.sleep(0.01)
