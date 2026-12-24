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
