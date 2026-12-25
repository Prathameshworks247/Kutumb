import { expect, test, vi } from "vitest";
import { signedInUser } from "./signed-in-user";

const aai = { id: "u1", phone_confirmed_at: "2026-12-25T00:00:00Z", user_metadata: { name: "आई" } };

function ask(user: object, status = 200, authorization = "Bearer t") {
  vi.stubGlobal("fetch", async () => Response.json(user, { status }));
  return signedInUser(new Request("http://x", { headers: { authorization } }));
}

test("needs a session, a confirmed phone and a name", async () => {
  expect(await ask(aai)).toEqual({ id: "u1", name: "आई" });
  expect(await ask(aai, 200, "")).toBeNull();
  expect(await ask({}, 401)).toBeNull();
  expect(await ask({ ...aai, phone_confirmed_at: undefined })).toBeNull(); // signed up by email
  expect(await ask({ ...aai, user_metadata: {} })).toBeNull();
});

test("a Supabase outage is not reported as being signed out", async () => {
  await expect(ask({}, 503)).rejects.toThrow("503");
});
