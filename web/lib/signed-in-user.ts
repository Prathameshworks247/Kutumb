import { isName } from "./name";

/** Asks Supabase who sent this request. Null unless they proved a phone number and chose a name. */
export async function signedInUser(request: Request): Promise<{ id: string; name: string } | null> {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return null;
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/user`, {
    headers: { authorization, apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY! },
    cache: "no-store",
  });
  if (response.status >= 500) throw new Error(`Supabase answered ${response.status}`);
  if (!response.ok) return null;
  const user = await response.json();
  // shortcut: the name lives on the login itself, until families need a profiles table to read each other's.
  const name = user.user_metadata?.name;
  return user.phone_confirmed_at && isName(name) ? { id: user.id, name } : null;
}
