# Kutumb
Every voice, every language, one family call

- [SPEC.md](SPEC.md): what it does
- [ARCHITECTURE.md](ARCHITECTURE.md): how it is built, and in what order

## Agent

Needs [uv](https://docs.astral.sh/uv/) and ffmpeg. Copy `agent/.env.example` to `agent/.env` and fill it in.

```bash
cd agent
uv run pytest                # no keys needed
uv run probe.py --help       # hear a cloned voice in other languages, with timings
uv run agent.py dev          # join calls
```

## Test call

Put the same LiveKit keys in `web/.env.local`, plus a `TEST_CALL_CODE` of your choice. Then, in two terminals:

```bash
cd agent && uv run agent.py dev
cd web && npm install && npm run dev      # http://localhost:3000
```

Join with the name you gave `probe.py --user` to speak in that cloned voice. Any other name gets a stock voice.
Browsers only allow the microphone on localhost or https, so a second device needs the page deployed.

`npm test` in `web/` checks who hears what.
