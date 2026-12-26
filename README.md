# Kutumb
Every voice, every language, one family call

- [SPEC.md](SPEC.md): what it does
- [ARCHITECTURE.md](ARCHITECTURE.md): how it is built, and in what order

## Agent

Needs [uv](https://docs.astral.sh/uv/) and ffmpeg. Create `agent/.env` with `SARVAM_API_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

```bash
cd agent
uv run pytest                # no keys needed
uv run probe.py --help       # hear a cloned voice in other languages, with timings
uv run agent.py dev          # join calls
```

## Web app

Copy `web/.env.example` to `web/.env.local` and fill it in with the same keys. Then, in two terminals:

```bash
cd agent && uv run agent.py dev
cd web && npm install && npm run dev      # http://localhost:3000
```

People sign in with a phone number. Until an SMS provider is set up, only the test numbers listed in Supabase (Authentication > Sign In / Providers > Phone) can.

The first time, they also choose a name, agree to voice cloning and record about 15 seconds. Then they create a family, or open an invite link from a relative.

Whoever starts a call is the host. Everyone else waits until the host drags them into a language, or taps them and picks one. `/demo/family` and `/demo` show the family page and call screen with a made-up family, without an account or sound.

Browsers only allow the microphone on localhost or https, so a second device needs the deployed page.

The database needs the tables in `supabase/migrations`. Once: `supabase link`, then `supabase db push`. Never run `supabase config push`: the test numbers in `supabase/config.toml` are public.

To work against a local Supabase instead (needs Docker), run `supabase start`. `supabase test db` checks who may read and change what.

While the agent is deployed, don't also run `agent.py dev` with the same LiveKit keys: calls go to either one.

## Deploy

The agent runs on LiveKit Cloud in Mumbai and the page on Vercel. With the [LiveKit CLI](https://docs.livekit.io/reference/developer-tools/livekit-cli/):

```bash
cd agent && lk cloud auth                                    # once
lk agent deploy
cd web && npx vercel deploy --prod
```

The deployed agent needs `SARVAM_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as secrets. The page needs the variables in `web/.env.example`.

`npm test` in `web/` checks who hears what and who may move people.
