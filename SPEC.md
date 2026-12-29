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
1. Sign in with **Google**, or with **phone number + OTP** (Supabase Auth; phone is switched off until an SMS provider is set up).
2. Enter a display name.
3. **Voice consent screen:** a checkbox stating the voice clone is created by Sarvam and used only inside the user's own family's Kutumb calls. The user cannot continue without it. Store `voice_consent_at`.
4. **Record voice sample:** read a short on-screen prompt (~15 s) in the browser (MediaRecorder). The user can play it back and re-record.
5. Upload the clip to a private Supabase Storage bucket. The server calls Sarvam `voice_cloning.create_voice` and stores the returned `voice_id` on the profile.
6. If cloning fails, show a retry. The user can't join calls without a `voice_id`. (Demo fallback: a Bulbul stock voice, see §8.)

### 3.2 Family group
- Any user can **create a family** (name) and becomes its creator.
- The creator shares an **invite link** (`/invite/{token}`). Whoever opens it, after signing in and finishing onboarding, joins the family.
- A user can belong to more than one family.
- The family page shows a map of India with each member at their hometown, which they pick themselves. It lists members and shows a **"Call live — Join"** banner while a call is running. There is no ringing or push notification.

### 3.3 Starting and joining a call
1. A member taps **Start call** on the family page and becomes the **host**. They are placed in a bubble straight away and pick their own language.
2. Other members see the "Call live" banner and tap **Join**.
3. New joiners land in the **waiting area**:
   - They **hear the original, untranslated audio** of everyone.
   - They **cannot speak**: they're muted, with publish permission denied.
   - They see a "Waiting for host to place you" screen.
4. The host sees joiners in the waiting area and **drags each one into a bubble**, which picks the language. Languages nobody is in yet float as small bubbles between the others, and open where someone is dropped in.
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
| Odia | `od-IN` (`or-IN` for realtime STT) |
| Assamese | `as-IN` |

## 5–7. Architecture, data model and API

See [ARCHITECTURE.md](ARCHITECTURE.md). Latency is best effort, with no hard target for the demo. Call audio and transcripts are never stored.

## 8. Error handling and fallbacks
- A failed clone falls back to a stock voice, and a failed translation shows the original text in the transcript.
- If translation stops altogether, clients show a "translation paused" banner and same-bubble audio keeps working.
- Users without a voice clone can't join calls and are sent back to recording.

## 9. Privacy
- **Explicit consent** before recording. The consent text and timestamp are stored.
- Voice samples sit in a private bucket. Clones are used only for the user's own utterances in their own families' calls.
- Anyone can delete their voice, recording and account. Families they created go too. `/privacy` says what is kept.
- Out of scope for the demo: data export.

## 10. Out of scope (demo)
Video, call recording, push or ringing notifications, text chat, billing, native mobile apps, phone dial-in (SIP), more than ~6 participants, automatic language detection, a hard latency SLA.

## 11. Open questions / risks
- **Voice Cloning is in beta.** Rate limits, latency and quality across languages are unverified. Test early.
- **Cost:** each utterance costs one STT stream, plus a translate call and a TTS stream for each other bubble. Fine for a demo, but monitor usage.
- **Echo:** listeners on speakers may feed translated audio back into their mic. Rely on browser echo cancellation and recommend headphones.

## 12. Demo acceptance checklist
- [ ] Two new users sign up with phone OTP, consent, record a sample and get a `voice_id`.
- [ ] User A creates a family, invites User B by link, and B joins.
- [ ] A starts a call in the Marathi bubble. B joins, hears raw audio in the waiting area, and A drags B into the English bubble.
- [ ] A speaks Marathi. B hears English in **A's voice**, and the transcript shows English for B and Marathi for A.
- [ ] B speaks English. A hears Marathi in B's voice.
- [ ] A third user in the Marathi bubble hears A's original voice directly, with no translation.
- [ ] A moves B to the Hindi bubble mid-call, and the next thing B hears is in Hindi.
- [ ] Speaking indicators and the "translating…" indicator work, and mute/leave work.
