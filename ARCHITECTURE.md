# Kutumb: architecture and build plan

What the product does is in [SPEC.md](SPEC.md). This file covers how it is built and in what order.
Items marked **(verify)** are assumptions that Phase 0 must confirm.

## 1. System overview

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js UI]
    LKC[LiveKit client]
  end
  subgraph Vercel
    API[Next.js route handlers]
  end
  subgraph Supabase
    AUTH[Google and phone sign-in]
    DB[(Postgres)]
    ST[(voice-samples bucket)]
  end
  subgraph LiveKit Cloud
    ROOM[Room, one per call]
    AG[Translation agent, Python, ap-south]
  end
  SV[Sarvam APIs]

  UI --> API
  UI --> AUTH
  UI -->|reads, families, invites| DB
  API --> DB
  API --> ST
  API -->|create voice| SV
  API -->|tokens, dispatch, moves| ROOM
  LKC <-->|audio + data| ROOM
  ROOM <--> AG
  AG -->|reads voice ids| DB
  AG <-->|STT, translate, clone| SV
```

There are three deployables. Each has one job:

| Part | Owns | Never does |
|---|---|---|
| `web/` (Next.js, Vercel) | Accounts, families, call lifecycle, **who is in which bubble** | Touch live audio |
| `agent/` (Python, LiveKit Cloud Mumbai) | Everything between a mic and a translated track | Decide bubble placement |
| `supabase/` | Durable data, access rules, families and invites | Store call audio or transcripts, or know about live calls |

## 2. Key decisions

| # | Decision | Why |
|---|---|---|
| 1 | **LiveKit is the only record of a live call.** Each family has one room, `family-{id}`. Its metadata holds who started the call and everyone's bubble; attributes mirror the bubbles. | Only the server can write metadata, and it lasts exactly as long as the room. Someone who refreshes goes back to their bubble. Call rows in Postgres would be a second copy to clean up after every crash. |
| 2 | **One translated track per (speaker, target bubble)**, named `tr:{speaker}:{lang}` | Two people can talk at once without queuing behind each other, and the UI knows whose voice is playing. |
| 3 | **Translate once per bubble, not per listener** | Cost and API calls grow with languages, not people. |
| 4 | **The agent uses the `sarvamai` SDK directly**, with `livekit.rtc` for audio | There is no conversational bot, so `AgentSession` doesn't fit. Voice cloning needs this SDK anyway, and its STT socket can switch language mid-call. |
| 5 | **`mayura:v1` in `modern-colloquial` mode; `sarvam-translate:v1` when either side is Assamese** | Sarvam Translate only offers formal register, which sounds stiff between relatives. Mayura doesn't cover Assamese. Marathi to Tamil works directly. |
| 6 | **Voice ids stay in a private table that the agent reads by user id** | LiveKit attributes are visible to everyone in the room. |
| 7 | **The family page polls for a live call every 5 s** | Enough for a banner. Move to Supabase Realtime if it feels slow. |

## 3. Life of one sentence

Aai (Marathi bubble) speaks; Rohan is in English, Meera is in Marathi.

```mermaid
sequenceDiagram
  participant A as Aai (mr)
  participant R as LiveKit room
  participant G as Agent
  participant S as Sarvam
  participant B as Rohan (en)
  participant M as Meera (mr)
  A->>R: mic track
  R->>M: raw audio, no processing
  R->>G: mic track
  G->>S: 16 kHz PCM, language mr-IN
  S-->>G: transcript.final after a pause
  G->>R: transcript (mr) to the Marathi bubble
  G->>S: translate mr to en
  S-->>G: English text
  G->>R: transcript (en) to the English bubble
  G->>S: clone socket: Aai's voice_id, en-IN
  S-->>G: PCM frames
  G->>R: track tr:aai:en-IN
  R->>B: English in Aai's voice
```

### Inside the agent

One job runs per room and holds one `SpeakerPipeline` per placed participant:

```
mic track → resample 16 kHz → STT socket → final text
   for each other active bubble L, in parallel:
      queue(speaker, L) → translate → clone socket → AudioSource → tr:{speaker}:{L}
```

- **Active bubbles** are worked out again for every sentence, so a move applies from the next one. An empty bubble costs nothing.
- **Order:** one queue and one worker per (speaker, L). Sentences can't overtake each other, and a slow language doesn't delay the rest.
- **Speaker moved:** send `config.update` with the new language on the open STT socket. It applies at the next utterance.
- **Sockets:** open one STT socket per speaker and one clone socket per (speaker, L), on first use, then reuse them. Space new connections about 300 ms apart, because Sarvam rejects bursts. Ping idle sockets: STT closes after 60 s without audio.
- **Backlog:** if a queue is more than 3 sentences behind, drop the oldest one's audio but still send its transcript. Falling ever further behind is worse than missing a line.
- **Odia** is `or-IN` for realtime STT and `od-IN` everywhere else. Convert only at the STT call.

### Latency

Measured on 25 Dec 2026 from a laptop, with short sentences on warm connections:

| Stage | Median |
|---|---|
| End of speech to transcript, including the 400 ms pause | 0.43 s |
| Translation, English to Hindi | 0.58 s |
| First cloned audio, reused socket (0.9 s on a new one) | 0.46 s |
| **Total** | **about 1.5 s** |

Long passages take longer: a 200-character one needed about 1 s to translate. In a browser call through LiveKit Cloud, from the speaker going quiet to the listener hearing the translation, it was **2.8 s for the first sentence and 2.2 s for the next**, with the agent on a laptop. With the agent in Mumbai every sentence took **2.0–2.1 s** (two calls, four sentences).

**Translations can run longer than the original.** A 20 s English recording became about 29 s of Hindi and 22 s of Marathi, so someone talking without a break will outrun their Hindi translation. Sarvam's `pace` setting can speed speech up; try it in Phase 1. Synthesis also runs only slightly faster than playback, so there is little slack.

The biggest setting we control is `silence_duration_ms`. We use 400: 600 added 0.2 s, and 300 cut a sentence in half, which hurts translation. The agent logs a timestamp for every stage of each sentence.

## 4. Call lifecycle

```mermaid
stateDiagram-v2
  [*] --> Waiting: member joins
  [*] --> InBubble: host starts call, picks language
  Waiting --> InBubble: host places them, mic allowed
  InBubble --> InBubble: host moves them
  InBubble --> Reconnecting: refresh or network drop
  Reconnecting --> InBubble: rejoins, bubble read from the room
  Waiting --> [*]: leaves
  InBubble --> [*]: leaves or call ends
```

- **Start:** create the family's room, dispatch the agent by name, return a token. The room name is the family's, so there is only ever one call. If two people tap Start in the same second, both get a bubble and the later one is host.
- **Host leaves:** host rights go to whoever has been present longest, and return to the starter if they come back. Server and browsers work this out with the same function (`web/lib/host.ts`), so nothing has to be written.
- **End:** the host's end route deletes the room. When everyone just leaves, LiveKit closes it shortly after.

### Permissions

| | Waiting | In a bubble |
|---|---|---|
| `canPublish` | `false`, set explicitly (LiveKit grants it if omitted) | `true`, microphone only |
| `canPublishData` | `false` | `false`, so nobody can fake a transcript line |
| `canUpdateOwnMetadata` | `false` | `false`, so nobody can move themselves |

Moves between bubbles change only the attribute. Turning `canPublish` off would unpublish the person's mic.

### What each browser plays

The client connects with auto-subscribe off and applies one pure function on every change:

```
shouldHear(me, track):
  me is waiting       → raw mic tracks only
  raw mic track       → speaker.bubble == me.bubble
  tr:{speaker}:{lang} → lang == me.bubble and speaker is not me
```

This decides what you hear. It isn't a security boundary: everyone in the room is family.

### Messages from the agent

| Topic | Payload | Sent to |
|---|---|---|
| `transcript` | `{utteranceId, speakerId, lang, text}` | Members of that bubble. The original also goes to the waiting area. |
| `status` | `{speakerId, state: "translating" \| "idle" \| "paused"}` | Everyone |

## 5. Data model

```sql
profiles          (id uuid pk → auth.users, name, hometown, portrait)
voices            (user_id pk → profiles, voice_id, sample_path, consent_text, consent_at)
families          (id, name, created_by)
family_members    (family_id, user_id, pk(family_id, user_id))
family_invites    (token pk, family_id, expires_at)
```

- `voices` is separate from `profiles` because row-level security hides rows, not columns, and relatives can read each other's profile. A browser can see only whether its own user has a voice, never a voice id.
- The phone number or email stays in `auth.users`.
- `DELETE /api/account` removes the cloned voice at Sarvam, then the recording, then the login. Everything else, including families the person created, goes with the login.
- The participant identity is the user id.
- Browsers **read** under RLS and write only their own profile. Families and invites change through three database functions (`create_family`, `create_invite`, `accept_invite`), so each change is one transaction. Voices are written by the server only.
- `supabase/tests/access.test.sql` checks these rules.

## 6. API

Family and voice routes check the session, then family membership, then do their work.

The browser signs in with Supabase and sends its access token as a `Bearer` header. Routes ask Supabase who that is, their name and their families (`web/lib/signed-in-user.ts`), and require a confirmed phone number, because Supabase also allows email sign-up unless it is turned off. There are no session cookies.

| Route | Extra rule |
|---|---|
| `POST /api/voice` | Consent required. Passes Sarvam's quality-check messages back to the user. Re-recording deletes the old Sarvam voice. |
| `GET /api/families/[id]/call` | Who is in the call now |
| `POST /api/families/[id]/call` | Starts or joins. Needs a voice. Body: a language, used by whoever starts. Restores an existing bubble. |
| `POST /api/call/move` | Host only. Bubble must be one of the 12 languages. |
| `POST /api/call/end` | Host only |

The last two prove who is asking with the signed token the person joined the call with, which also names the room.

**Voice sample format:** browsers record WebM or MP4, and neither is on Sarvam's list. Convert to mono 16-bit WAV in the browser before upload (about 700 KB for 15 s at 24 kHz).

## 7. When things fail

| Failure | What happens |
|---|---|
| Clone fails before any audio | Say that sentence in a Bulbul stock voice. For Assamese, transcript only, because Bulbul doesn't speak it. |
| Clone fails partway | Drop the rest, reconnect, carry on. Don't replay half a sentence. |
| Translate fails | Retry once, then show the original text in the transcript |
| STT socket drops | Reconnect with backoff. The current sentence is lost. |
| Out of credits (402) or rate limited (429) | "Translation paused" banner. Same-bubble audio still works. |
| Agent gone | Same banner, triggered by the agent participant leaving |

## 8. Limits and cost

On Sarvam's pay-as-you-go plan:

- **Rate:** translate and voice cloning each allow 60 requests/min, shared by the whole account. With 3 languages in a call, each sentence needs 2 translations, so about 30 sentences/min. With 6 languages it's 12, which a lively call would hit. **Demo with 2 or 3 languages.** Whether reused clone sockets count per sentence: **(verify)**.
- **Voices:** 50 saved voices, so at most 50 users.
- **Cost:** STT is ₹0.49/min. Translate and cloning are ₹2 per 1,000 characters each. Assuming about 800 characters per minute of speech, that is **about ₹4 per spoken minute with one other language, and ₹7 with two**. The ₹100 signup credit covers roughly 25 minutes of one-to-one talking.

## 9. Repo layout

```
web/                     Next.js App Router
  app/                   pages and api routes above
  lib/                   supabase and livekit helpers; languages.ts; should-hear.ts; wav.ts
agent/
  agent.py               entrypoint, room events, voice lookup
  pipeline.py            SpeakerPipeline, queues
  sarvam.py              STT, translate, clone calls
  tests/
supabase/migrations/     schema, RLS, family functions
supabase/tests/          access rules
```

The language list exists twice, in TypeScript and Python. It is 12 fixed rows, so sharing it isn't worth a build step.

**Secrets:** `web/` needs the Supabase service key, LiveKit key and Sarvam key. `agent/` needs the Supabase service key and Sarvam key; LiveKit Cloud supplies its own.

## 10. Build plan

The riskiest part goes first. If cloned voices sound wrong or arrive too late, the product changes, so find out before building screens.

| Phase | Build | Done when |
|---|---|---|
| **0. Prove the voice** | A script: WAV in one language → STT → translate → clone → WAV out. Compare Mayura and Sarvam Translate. Settle every **(verify)** above. | A native speaker recognises the voice and accepts the translation in 3 language pairs, and stage timings are recorded |
| **1. Two-way translated call** | The agent plus one bare page with hardcoded users and bubbles | Two laptops hold a conversation in two languages |
| **2. Bubbles** | Schema, move route, waiting area, `shouldHear`, drag and drop with a tap-to-move menu for touch and keyboard | Three people in two bubbles; a mid-call move works; a refresh keeps the bubble |
| **3. People** | Phone OTP, consent and recording, families, invites, start/join, host transfer | A new user goes from invite link to call unaided |
| **4. Demo ready** | Transcript panel, indicators, failure banners, visual design, deployment | Every item in SPEC.md §12 passes on the deployed app, on phones |

**Tests kept in the repo:** `shouldHear`; queue order and backlog dropping, with a fake Sarvam; the move route rejecting non-hosts; RLS hiding `voices` and other families.

## 11. Needs action early

- **SMS to India.** Domestic sender IDs need company registration on India's DLT system. Twilio's international route doesn't, but test that codes arrive on Jio, Airtel and Vi. For development and as a demo-day backup, Supabase can map set phone numbers to fixed codes.
- **Accounts:** Sarvam key with credits beyond the free ₹100, LiveKit Cloud, Supabase, Twilio, Vercel.
- **Headphones for the demo.** On loudspeaker, the mic can pick up a translation and translate it again. Two people in one room must both wear them.
