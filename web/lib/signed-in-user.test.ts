import { expect, test, vi } from "vitest";
import { signedInUser } from "./signed-in-user";

const login = { id: "u1", phone_confirmed_at: "2026-12-25T00:00:00Z" };
const aai = { name: "आई", voices: { user_id: "u1" }, family_members: [{ family_id: "f1" }] };

function ask({ user = login as object, profiles = [aai] as object[], status = 200, authorization = "Bearer t" } = {}) {
  vi.stubGlobal("fetch", async (url: string) => Response.json(url.includes("/auth/") ? user : profiles, { status }));
  return signedInUser(new Request("http://x", { headers: { authorization } }));
}

test("needs a session, a confirmed phone or email and a profile", async () => {
  expect(await ask()).toEqual({ id: "u1", name: "आई", hasVoice: true, families: ["f1"] });
  expect(await ask({ profiles: [{ ...aai, voices: null, family_members: [] }] })).toMatchObject({ hasVoice: false, families: [] });
  expect(await ask({ authorization: "" })).toBeNull();
  expect(await ask({ status: 401 })).toBeNull();
  expect(await ask({ user: { id: "u1", email_confirmed_at: "2026-12-27T00:00:00Z" } })).toMatchObject({ id: "u1" }); // Google
  expect(await ask({ user: { id: "u1", email: "a@b.c" } })).toBeNull(); // typed an email, never proved it
  expect(await ask({ profiles: [] })).toBeNull();
});

test("a Supabase outage is not reported as being signed out", async () => {
  await expect(ask({ status: 503 })).rejects.toThrow("503");
});
