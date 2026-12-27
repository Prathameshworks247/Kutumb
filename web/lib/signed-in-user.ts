export type User = { id: string; name: string; hasVoice: boolean; families: string[] };

/** Asks Supabase who sent this request. Null unless they proved a phone number or email and chose a name. */
export async function signedInUser(request: Request): Promise<User | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const ask = async (path: string) => {
    const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}${path}`, {
      headers: { authorization, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
      cache: "no-store",
    });
    if (response.status >= 500) throw new Error(`Supabase answered ${response.status}`);
    return response.ok ? response.json() : null;
  };

  const login = await ask("/auth/v1/user");
  if (!login?.phone_confirmed_at && !login?.email_confirmed_at) return null; // Google confirms the email
  // Read with their own token, so the database's access rules apply.
  const found = await ask(`/rest/v1/profiles?id=eq.${login.id}&select=name,voices(user_id),family_members(family_id)`);
  if (!found?.[0]) return null;
  const { name, voices, family_members } = found[0];
  return {
    id: login.id,
    name,
    hasVoice: voices !== null,
    families: family_members.map((row: { family_id: string }) => row.family_id),
  };
}
