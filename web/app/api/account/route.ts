import { signedInUser } from "@/lib/signed-in-user";
import { adminDatabase, deleteVoice } from "@/lib/voices";

/** Deletes everything we hold about you. The login goes last, so if a step fails you can sign in and try again. */
export async function DELETE(request: Request) {
  const user = await signedInUser(request);
  if (!user) return Response.json({ error: "Sign in again." }, { status: 401 });
  const database = adminDatabase();
  try {
    const voice = await database.from("voices").select("voice_id, sample_path").eq("user_id", user.id).maybeSingle();
    if (voice.error) throw voice.error;
    if (voice.data) {
      await deleteVoice(voice.data.voice_id);
      const removed = await database.storage.from("voice-samples").remove([voice.data.sample_path]);
      if (removed.error) throw removed.error;
    }
    // Takes the profile, voice, memberships and families they created with it.
    const gone = await database.auth.admin.deleteUser(user.id);
    if (gone.error) throw gone.error;
  } catch (error) {
    console.error("account not deleted", user.id, error);
    return Response.json({ error: "Couldn't delete everything. Try again in a minute." }, { status: 502 });
  }
  return Response.json({ ok: true });
}
