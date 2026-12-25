import { createClient } from "@supabase/supabase-js";
import { CONSENT } from "@/lib/consent";
import { isLanguage } from "@/lib/languages";
import { signedInUser } from "@/lib/signed-in-user";

const SARVAM = "https://api.sarvam.ai/voices";
const MAX_BYTES = 4_000_000; // Vercel refuses bodies over 4.5 MB. 20 s of our audio is 1 MB.

/** Makes a cloned voice from a recording. Recording again replaces the old voice. */
export async function POST(request: Request) {
  const user = await signedInUser(request);
  if (!user) return Response.json({ error: "Sign in again." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  const language = form?.get("language");
  if (form?.get("consent") !== CONSENT) {
    return Response.json({ error: "Tick the box to agree first. If you did, reload the page." }, { status: 400 });
  }
  if (!isLanguage(language)) return Response.json({ error: "Pick a language." }, { status: 400 });
  if (!(file instanceof File) || file.size > MAX_BYTES) {
    return Response.json({ error: "That recording can't be used. Record again." }, { status: 400 });
  }

  const headers = { "api-subscription-key": process.env.SARVAM_API_KEY! };
  const upload = new FormData();
  upload.set("file", new File([file], "voice.wav", { type: "audio/wav" }));
  upload.set("name", `kutumb-${user.id}`);
  upload.set("language", language);
  const answer = await fetch(`${SARVAM}/create`, { method: "POST", headers, body: upload });
  const made = await answer.json().catch(() => null);
  if (!answer.ok) {
    console.error("voice not created", answer.status, JSON.stringify(made));
    // Sarvam says in plain words what was wrong with the recording. The first reason is the main one.
    const reason: string | undefined = made?.error?.failure_reasons?.[0];
    return reason
      ? Response.json({ error: reason }, { status: 422 })
      : Response.json({ error: "Couldn't make your voice right now. Try again in a minute." }, { status: 502 });
  }
  const voiceId: string = made.data.voice_id;
  const forget = (id: string) =>
    fetch(`${SARVAM}/delete/${id}`, { method: "DELETE", headers })
      .then((r) => { if (!r.ok) throw new Error(`Sarvam answered ${r.status}`); })
      .catch((error) => console.error("voice not deleted", id, error));

  const database = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false },
    // Unused here, but Node 20 has no WebSocket of its own and the client refuses to start without one.
    realtime: { transport: class {} as never },
  });
  const old = await database.from("voices").select("voice_id").eq("user_id", user.id).maybeSingle();
  const path = `${user.id}.wav`;
  const stored = old.error ? old : await database.storage.from("voice-samples").upload(path, file, { contentType: "audio/wav", upsert: true });
  const saved = stored.error ? stored : await database.from("voices").upsert({
    user_id: user.id, voice_id: voiceId, sample_path: path, consent_text: CONSENT, consent_at: new Date().toISOString(),
  });
  if (saved.error) {
    console.error("voice not saved", saved.error);
    await forget(voiceId); // the plan allows 50 voices, so don't leave one nobody owns
    return Response.json({ error: "Couldn't save your voice. Try again in a minute." }, { status: 502 });
  }
  if (old.data) await forget(old.data.voice_id);
  return Response.json({ ok: true });
}
