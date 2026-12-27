import { createClient } from "@supabase/supabase-js";

export const SARVAM = "https://api.sarvam.ai/voices";

/** Server only. Skips row-level security, so check who is asking first. */
export const adminDatabase = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false },
  // Unused here, but Node 20 has no WebSocket of its own and the client refuses to start without one.
  realtime: { transport: class {} as never },
});

/** Deletes a cloned voice at Sarvam. One that is already gone counts as deleted. */
export async function deleteVoice(id: string) {
  const answer = await fetch(`${SARVAM}/delete/${id}`, { method: "DELETE", headers: { "api-subscription-key": process.env.SARVAM_API_KEY! } });
  if (!answer.ok && answer.status !== 404) throw new Error(`Sarvam answered ${answer.status}`);
}
