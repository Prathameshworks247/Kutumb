from aiohttp import web

from agent import load_voice


async def test_load_voice(monkeypatch):
    async def voices(request: web.Request) -> web.Response:
        if request.headers["apikey"] != "secret":
            return web.json_response({"message": "no"}, status=401)
        known = request.query["user_id"] == "eq.aai"
        return web.json_response([{"voice_id": "svc-1"}] if known else [])

    app = web.Application()
    app.router.add_get("/rest/v1/voices", voices)
    runner = web.AppRunner(app)
    await runner.setup()
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    monkeypatch.setenv("SUPABASE_URL", f"http://127.0.0.1:{site._server.sockets[0].getsockname()[1]}")
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "secret")

    assert await load_voice("aai") == "svc-1"
    assert await load_voice("stranger") is None
    monkeypatch.setenv("SUPABASE_SECRET_KEY", "wrong")
    assert await load_voice("aai") is None  # the call goes on with a stock voice
    monkeypatch.delenv("SUPABASE_URL")
    assert await load_voice("aai") is None
    await runner.cleanup()
