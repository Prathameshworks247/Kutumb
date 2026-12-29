<div align="center">

# Kutumb

**Every voice, every language, one family call**

Speak the way you do at home. Your family hears you in their own language, still in your voice.

**[Watch the video](https://drive.google.com/file/d/17kwiq5yR2aBZ6sFSnc32STgYiingX-lu/view?usp=sharing)** (2 minutes, with sound) · **[Try the demo](https://kutumb-mu.vercel.app/demo/family)** (with voices; no sign-in or microphone) · [Open Kutumb](https://kutumb-mu.vercel.app)

![The map of India dives into a call, and the host drags Meera into Bengali](docs/images/demo.gif)

</div>

## The idea

*Kutumb* means family. In many Indian families, grandparents, parents and children are each most at home in a different language, so on a group call someone always ends up translating or staying quiet.

In Kutumb everyone sits in a **language bubble**. Aai speaks Marathi, and Thatha hears her in Tamil while Rohan hears her in English, both in a copy of her own voice. People in the same bubble hear each other directly, with nothing in between.

## Watch it work

[![Three screens in one call: Rohan speaks English, and about 2 seconds later Aai hears him in Marathi and Thatha in Tamil, in his own voice](docs/images/demo-video.jpg)](https://drive.google.com/file/d/17kwiq5yR2aBZ6sFSnc32STgYiingX-lu/view?usp=sharing)

A real call between three browsers, at its real speed, showing how long each translation took. Follow the green outline: it marks whose device you are hearing. The family is played by computer voices.

## A look around

### One voice crosses India

The home page opens in the dark. A single voice sets off from Pune, lights each town in its own language as it passes, and then the whole map gathers itself into the name. Any key or tap skips it.

![The name Kutumb, made of thousands of dots of light](docs/images/opening.jpg)

### Your voice is your picture

As you record your voice, it shapes clay on a potter's wheel: time goes around, pitch goes up, and louder parts stand out. What comes off the wheel is your picture everywhere in Kutumb, and it swells when you speak.

### Your family on the map

Everyone's hometown, on a 3D map of India lit for the time it is there now. Threads run from you to each relative, and people already on a call pulse. From 26 December to 5 January there are New Year fireworks over it, and a countdown to midnight in India.

| Night | Early evening |
|---|---|
| ![Map of India at night with glowing hometowns](docs/images/map-night.jpg) | ![The same map in the early evening](docs/images/map-dusk.jpg) |

### The call

Join, and the map becomes the call: each lamp lifts off its town and grows into a bubble. The bubble of whoever is speaking fills and ripples with their voice, and threads show who is hearing a translation.

![A call with Marathi, Tamil and English bubbles](docs/images/call.jpg)

- **The host decides who hears what** by dragging people between bubbles. Tapping someone, or using the keyboard, works too.
- **New people wait first.** They hear the original voices, and can speak once the host places them.
- **Captions and a transcript** appear in the language you are hearing.

### On a phone, and afterwards

After a call you get a keepsake: every thread is something someone said. The words themselves aren't kept.

| Map | Call | Keepsake |
|---|---|---|
| ![Map on a phone](docs/images/phone-map.jpg) | ![Call on a phone](docs/images/phone-call.jpg) | ![Keepsake picture with threads between three people](docs/images/keepsake.jpg) |

## Languages

English, हिन्दी, मराठी, বাংলা, தமிழ், తెలుగు, ಕನ್ನಡ, മലയാളം, ગુજરાતી, ਪੰਜਾਬੀ, ଓଡ଼ିଆ and অসমীয়া. Any of them to any other.

## How it works

```mermaid
flowchart LR
  A["Aai speaks Marathi"] --> R(("LiveKit room"))
  R -->|"original voice"| M["Others in the Marathi bubble"]
  R --> G["Translation agent"]
  G --> S1["Sarvam: speech to text"] --> S2["Sarvam: translate"] --> S3["Sarvam: speak in Aai's voice"]
  S3 -->|"one track per language"| R
  R -->|"Tamil, in Aai's voice"| T["Tamil bubble"]
  R -->|"English, in Aai's voice"| E["English bubble"]
```

### Sarvam products used

| Sarvam product | What it does in Kutumb |
|---|---|
| Saaras v4 (`saaras:v4`) | Turns speech into text |
| Mayura (`mayura:v1`) | Translates each sentence |
| Sarvam-Translate (`sarvam-translate:v1`) | Translates to and from Assamese |
| Voice cloning (beta) | Speaks the translation in the speaker's own voice |
| Bulbul v4 Flash (`bulbul:v4-flash`) | Backup voice, if a cloned one can't be used |

- **About 2 seconds** from someone going quiet to the translation being heard, measured in browser calls with the agent in Mumbai (two calls, four sentences).
- **Translated once per language, not per listener**, so a bigger bubble costs nothing extra.
- **LiveKit is the only record of a live call.** Someone who refreshes the page goes back to their bubble.

| Part | What it does | Built with |
|---|---|---|
| [`web/`](web) | Accounts, families, the call screen and who is in which bubble | Next.js, React, three.js, Tailwind CSS, on Vercel |
| [`agent/`](agent) | Everything between a microphone and a translated voice | Python, LiveKit Agents, Sarvam AI, on LiveKit Cloud |
| [`supabase/`](supabase) | People, families, invites and who may read what | Postgres with row-level security |

More detail: [SPEC.md](SPEC.md) says what it does, and [ARCHITECTURE.md](ARCHITECTURE.md) how and why it is built this way.

## Privacy

- A voice is copied only after its owner agrees, and is used only for their own words in their own family's calls.
- Kutumb doesn't record calls or save what was said.
- Recordings sit in private storage, and relatives can't download them.
- Anyone can delete their voice, recording and account.

## Run it yourself

You need Node.js 22 or newer, [uv](https://docs.astral.sh/uv/), ffmpeg, and accounts with [Sarvam AI](https://www.sarvam.ai), [LiveKit Cloud](https://cloud.livekit.io) and [Supabase](https://supabase.com).

**Just the demo pages** need no real accounts. Copy `web/.env.example` to `web/.env.local`, set `NEXT_PUBLIC_SUPABASE_URL=http://localhost` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=none`, then open http://localhost:3000/demo/family:

```bash
cd web && npm install && npm run dev
```

**For real calls:**

1. **Keys.** Fill in `web/.env.local`, and copy `agent/.env.example` to `agent/.env`. The agent needs `SARVAM_API_KEY`, `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
2. **Database.** With the [Supabase CLI](https://supabase.com/docs/guides/cli), run `supabase link`, then `supabase db push`. Never run `supabase config push`: the test numbers in `supabase/config.toml` are public.
3. **Sign-in,** in the Supabase dashboard under Authentication:
   - **Google:** add a client ID and secret under Sign In / Providers, and your site under URL Configuration.
   - **Phone:** switched off for now, because it needs an SMS provider. The code is commented out in `web/app/account.tsx`.
4. **Start both parts,** in two terminals:

   ```bash
   cd agent && uv run agent.py dev
   cd web && npm run dev                    # http://localhost:3000
   ```

Wear headphones, or the microphone picks up the translations. Browsers allow the microphone only on localhost or https, so a second device needs a deployed page. While the agent is deployed, don't also run `agent.py dev` with the same LiveKit keys: calls go to either one.

### Tests

```bash
cd web && npm test                  # who hears what, who may move people, layout, map
cd agent && uv run pytest           # the translation pipeline, no keys needed
supabase start && supabase test db  # who may read and change what (needs Docker)
```

`uv run probe.py --help` in `agent/` lets you hear a cloned voice in other languages, with timings.

### Deploy

```bash
cd agent && lk cloud auth && lk agent deploy   # LiveKit CLI
cd web && npx vercel deploy --prod
```

The deployed agent needs `SARVAM_API_KEY`, `SUPABASE_URL` and `SUPABASE_SECRET_KEY` as secrets. The page needs the variables in `web/.env.example`.

## Known limits

- Six people per call.
- Sarvam's Starter plan holds 50 cloned voices in total.
- Voice cloning is in beta, and its quality varies between languages.
- The map's outline and mountains are drawn by hand to look right, not to measure from.
