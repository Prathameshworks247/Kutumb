# Kutumb — Spec

> Every voice, every language, one family call.

## 1. What it is

Kutumb is a web app for **live translated family voice calls**. Each person in a call belongs to one **language bubble**. Whatever anyone says, every other bubble hears it **translated into its own language, in the speaker's cloned voice**. People in the speaker's own bubble hear the original voice.

**Stage:** hackathon / demo. Optimize for a working, impressive end-to-end flow, not scale or polish.

## 2. Users and roles

| Role | Who | Can |
|---|---|---|
| Member | Anyone in a family group | Join a live call, mute, leave |
| Family creator | Person who created the family | Everything a member can, plus invite others |
| Host | Whoever **started** the current call | Place people from the waiting area into bubbles, drag people between bubbles |

There is one host per call, and the host is also a participant in a bubble.

## 3. User flows

### 3.1 Sign up / onboarding
1. Sign in with **phone number + OTP** (Supabase Auth, Twilio SMS).
2. Enter a display name.
3. **Voice consent screen:** a checkbox stating the voice clone is created by Sarvam and used only inside the user's own family's Kutumb calls. The user cannot continue without it. Store `voice_consent_at`.
4. **Record voice sample:** read a short on-screen prompt (~15 s) in the browser (MediaRecorder). The user can play it back and re-record.
5. Upload the clip to a private Supabase Storage bucket. The server calls Sarvam `voice_cloning.create_voice` and stores the returned `voice_id` on the profile.
6. If cloning fails, show a retry. The user can't join calls without a `voice_id`. (Demo fallback: a Bulbul stock voice, see §8.)

### 3.2 Family group
- Any user can **create a family** (name) and becomes its creator.
- The creator shares an **invite link** (`/invite/{token}`). Whoever opens it, after signing in and finishing onboarding, joins the family.
- A user can belong to more than one family.
- The family page lists members and shows a **"Call live — Join"** banner while a call is running. There is no ringing or push notification.

### 3.3 Starting and joining a call
1. A member taps **Start call** on the family page and becomes the **host**. They are placed in a bubble straight away and pick their own language.
2. Other members see the "Call live" banner and tap **Join**.
3. New joiners land in the **waiting area**:
   - They **hear the original, untranslated audio** of everyone.
   - They **cannot speak**: they're muted, with publish permission denied.
   - They see a "Waiting for host to place you" screen.
4. The host sees joiners in the waiting area and **drags each one into a bubble**, which picks the language. Bubbles that don't exist yet are created by dragging into a "+ New language" drop zone.
5. Once placed, the person can speak, and hears translated audio for their bubble.

### 3.4 In a call
- **Bubbles view:** bubbles are shown as groups labelled by language, with participant avatars inside.
- **Who's speaking:** an avatar lights up when its owner talks. A small "translating…" indicator shows on the speaker while a translation is being generated or played to other bubbles.
- **Live transcript:** a scrolling panel showing every utterance **in the listener's bubble language**, labelled with the speaker's name.
- **Controls:** mute/unmute and leave. The host has an end-call button for everyone.
- **Host drag-and-drop:** the host can drag any participant, including themselves, to another bubble at any time. The change takes effect for their next utterance.
- If the host leaves, the call keeps running and host rights pass to the longest-present participant.
- The call ends when the last person leaves or the host ends it.

## 4. Languages

The supported set is the languages that **every** stage of the pipeline handles. Voice cloning is the limiting stage, with 12 languages:

| Language | Code |
|---|---|
| English (India) | `en-IN` |
| Hindi | `hi-IN` |
| Marathi | `mr-IN` |
| Bengali | `bn-IN` |
| Tamil | `ta-IN` |
| Telugu | `te-IN` |
| Kannada | `kn-IN` |
| Malayalam | `ml-IN` |
| Gujarati | `gu-IN` |
| Punjabi | `pa-IN` |
| Odia | `od-IN` (cloning) / possibly `or-IN` (realtime STT): **verify and map** |
| Assamese | `as-IN` |

## 5. Architecture

```
Browser (Next.js on Vercel)
  ├─ Supabase Auth (phone OTP), Postgres, Storage
  ├─ Next.js API routes: LiveKit token, host actions, voice clone creation
  └─ LiveKit client SDK ── LiveKit Cloud room ── Kutumb translation agent (Python, LiveKit Cloud)
                                                      ├─ Sarvam STT realtime (Saaras v4)
                                                      ├─ Sarvam Translate
                                                      └─ Sarvam Instant Voice Cloning (WebSocket stream)
```

### 5.1 Stack
- **Frontend:** Next.js (App Router) + TypeScript, LiveKit React components, deployed on **Vercel**.
- **DB / auth / storage:** **Supabase** (Postgres, phone OTP via Twilio, private bucket `voice-samples`).
- **Realtime media:** **LiveKit Cloud**.
- **Translation agent:** **Python**, `livekit-agents[sarvam]>=1.9`, deployed to LiveKit Cloud. Dispatched one per room.
- **AI:** Sarvam (`SARVAM_API_KEY` held only by the server and agent).

### 5.2 Room state: the source of truth for bubbles
Bubble membership lives in **LiveKit participant attributes**, not the DB, so the agent and all clients see changes live:
- `bubble`: a language code, or `waiting`
- `role`: `host` | `member`
- `voice_id`: the Sarvam clone id (set in the access token; never shown in UI)
- `user_id`, `name`

Host actions (place or move) go to a Next.js API route (`POST /api/calls/{id}/move`). The route checks the caller is the host, then calls the LiveKit server API to:
1. update the target's `bubble` attribute
2. set `canPublish: true` when moving out of `waiting`

Clients never set their own `bubble`.

### 5.3 Translation pipeline (agent)
The agent runs a custom pipeline per speaker. It does **not** use `AgentSession`, because no LLM conversation is involved.

For each participant audio track whose `bubble != waiting`:
1. **STT:** stream the audio into `sarvam.STTRealtime` (Saaras v4) with the source language set to the speaker's `bubble`. Interim results drive the "speaking/translating" indicators. Final segments, split at pauses (STT end-of-turn), trigger translation.
2. **Fan out:** for each *other* active bubble language L in the room:
   - **Translate** the final text from the source language to L with **Sarvam Translate**.
   - **Synthesize** it with **Instant Voice Cloning streaming** (`/voices/clone/ws`), using the speaker's `voice_id` and `language_code = L`. This is cross-lingual, so the clone made at signup works for every target language.
   - **Publish** the audio on a track named `tr:{speaker_user_id}:{L}`. The track is created lazily and reused.
3. **Transcript:** publish a data message on topic `transcript`, containing `{speaker_user_id, utterance_id, lang, text}`, for the source text and for each translation. Clients show only messages matching their bubble.
4. Read bubble membership afresh for each utterance, so host moves apply to the next utterance.
5. Ignore audio from participants in `waiting`. They can't publish anyway.

**Per-utterance ordering:** a speaker's utterances play to a bubble in order, through a queue per `(speaker, bubble)`. Different speakers have separate tracks, so overlapping speech from two people is mixed by the listener's browser and nothing has to wait.

### 5.4 What each client subscribes to
Subscription is set up on the client (manual subscribe), driven by participant attributes:

| Listener in… | Subscribes to |
|---|---|
| Bubble L | Raw mic tracks of participants whose `bubble == L`, plus every `tr:*:{L}` track |
| `waiting` | Raw mic tracks of everyone (original audio) |

Subscriptions are recomputed whenever any participant's `bubble` attribute changes.

### 5.5 Latency
Best effort, with no hard target for the demo. Expect roughly 1.5–3 s from the end of a phrase until the translated voice starts. Sentence-level chunking (translate on STT final, stream TTS) is the main lever. Log stage timings in the agent (STT final → translate done → first TTS byte → track write).

## 6. Data model (Supabase Postgres)

```sql
profiles        (id uuid pk = auth.users.id, phone text, name text,
                 voice_id text, voice_sample_path text, voice_consent_at timestamptz,
                 created_at timestamptz)
families        (id uuid pk, name text, created_by uuid → profiles, created_at)
family_members  (family_id → families, user_id → profiles, joined_at, pk(family_id,user_id))
family_invites  (token text pk, family_id → families, created_by → profiles,
                 created_at, expires_at)
calls           (id uuid pk, family_id → families, room_name text unique,
                 host_id → profiles, started_at, ended_at null)
```

- **RLS:** users can read families they belong to and the members of those families. Only the creator can create invites. `voice_id` and `voice_sample_path` are readable only by their owner and the service role.
- **One live call per family** at a time: `calls` where `ended_at is null`.
- Call audio and transcripts are **not persisted**. Transcripts exist only as live data messages.

## 7. API surface (Next.js)

| Route | Purpose |
|---|---|
| `POST /api/voice` | Upload the sample, call Sarvam `create_voice`, save `voice_id` (requires consent) |
| `POST /api/families` | Create a family |
| `POST /api/families/{id}/invites` | Create an invite link (creator only) |
| `POST /api/invites/{token}/accept` | Join the family |
| `POST /api/families/{id}/calls` | Start a call: create a `calls` row and LiveKit room, dispatch the agent, return a host token |
| `POST /api/calls/{id}/token` | Join token for a member (`bubble=waiting`, `canPublish=false`) |
| `POST /api/calls/{id}/move` | Host only: `{user_id, bubble}` |
| `POST /api/calls/{id}/end` | Host only: end the call for everyone |

Every route checks the Supabase session and family membership server-side. LiveKit and Sarvam secrets never reach the browser.

## 8. Error handling and fallbacks
- **Clone TTS fails or times out** for an utterance: fall back to a Bulbul stock voice (`sarvam.TTS`, `bulbul:v4-flash`) and keep going.
- **Translate fails:** skip that bubble for that utterance and still show the source text in the transcript.
- **Agent crashes:** clients show a "translation paused" banner. LiveKit redispatches the agent.
- **No `voice_id`** (onboarding not finished): block joining calls and send the user back to recording.

## 9. Privacy
- **Explicit consent** before recording. The consent text and timestamp are stored.
- Voice samples sit in a private bucket. Clones are used only for the user's own utterances in their own families' calls.
- Out of scope for the demo: deleting a voice, and data export.

## 10. Out of scope (demo)
Video, call recording, push or ringing notifications, text chat, voice deletion, billing, native mobile apps, phone dial-in (SIP), more than ~6 participants, automatic language detection, a hard latency SLA.

## 11. Open questions / risks
- **Voice Cloning is in beta.** Rate limits, latency and quality across languages are unverified. Test early.
- **Odia language code** differs between realtime STT and cloning (`or-IN` vs `od-IN`). Needs a mapping table.
- **Cost:** each utterance costs one STT stream, plus a translate call and a TTS stream for each other bubble. Fine for a demo, but monitor usage.
- **Echo:** listeners on speakers may feed translated audio back into their mic. Rely on browser echo cancellation and recommend headphones.

## 12. Demo acceptance checklist
- [ ] Two new users sign up with phone OTP, consent, record a sample and get a `voice_id`.
- [ ] User A creates a family, invites User B by link, and B joins.
- [ ] A starts a call in the Marathi bubble. B joins, hears raw audio in the waiting area, and A drags B into the English bubble.
- [ ] A speaks Marathi. B hears English in **A's voice**, and the transcript shows English for B and Marathi for A.
- [ ] B speaks English. A hears Marathi in B's voice.
- [ ] A third user in the Marathi bubble hears A's original voice directly, with no translation.
- [ ] A moves B to the Hindi bubble mid-call, and B's next heard utterance is in Hindi.
- [ ] Speaking indicators and the "translating…" indicator work, and mute/leave work.
