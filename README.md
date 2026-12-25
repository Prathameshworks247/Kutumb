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

The first person to join is the host. Everyone else waits until the host drags them into a language, or picks one from the menu next to their name.

Join with the name you gave `probe.py --user` to speak in that cloned voice. Any other name gets a stock voice.
Browsers only allow the microphone on localhost or https, so a second device needs the deployed page.

While the agent is deployed, don't also run `agent.py dev` with the same LiveKit keys: calls go to either one.

## Deploy

The agent runs on LiveKit Cloud in Mumbai and the page on Vercel. With the [LiveKit CLI](https://docs.livekit.io/reference/developer-tools/livekit-cli/):

```bash
cd agent && lk cloud auth                                    # once
lk agent deploy --secret-mount ./voices.json                 # rerun after probe.py saves a new voice
cd web && npx vercel deploy --prod
```

The deployed agent needs `SARVAM_API_KEY` as a secret. The page needs the four variables in `web/.env.example`.

`npm test` in `web/` checks who hears what and who may move people.
