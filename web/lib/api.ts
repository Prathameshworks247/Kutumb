import { supabase } from "./supabase";

/** Calls one of our routes as the signed-in user. Throws an Error with a message to show. */
export async function api(path: string, init: RequestInit = {}) {
  const { data } = await supabase().auth.getSession();
  const response = await fetch(path, { ...init, headers: { authorization: `Bearer ${data.session?.access_token}` } })
    .catch(() => { throw new Error("Couldn't connect. Check your internet and try again."); });
  const answer = await response.json().catch(() => null);
  if (!response.ok || !answer) throw new Error(answer?.error ?? "Something went wrong. Try again in a minute.");
  return answer;
}
