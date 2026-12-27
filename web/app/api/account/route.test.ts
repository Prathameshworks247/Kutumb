import { beforeEach, expect, test, vi } from "vitest";
import { signedInUser } from "@/lib/signed-in-user";
import { DELETE } from "./route";

process.env.NEXT_PUBLIC_SUPABASE_URL = "http://db";
process.env.SUPABASE_SECRET_KEY = "secret";
process.env.SARVAM_API_KEY = "key";
vi.mock("@/lib/signed-in-user");
vi.spyOn(console, "error").mockImplementation(() => {});

const AAI = "11111111-1111-4111-8111-111111111111"; // Supabase refuses to delete anything but a uuid
let calls: string[];
let sarvam = 204;
beforeEach(() => {
  calls = [];
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const { host, pathname } = new URL(input);
    calls.push(`${init?.method} ${host}${pathname}`);
    if (host === "api.sarvam.ai") return new Response(null, { status: sarvam });
    return Response.json(pathname.includes("/rest/") ? [{ voice_id: "v1", sample_path: "aai.wav" }] : {});
  });
});
const remove = async () => (await DELETE(new Request("http://x", { method: "DELETE" }))).status;

test("deletes the voice, the recording, then the login", async () => {
  vi.mocked(signedInUser).mockResolvedValue({ id: AAI, name: "आई", hasVoice: true, families: [] });
  for (sarvam of [204, 404]) {
    calls = [];
    expect(await remove()).toBe(200);
    expect(calls.filter((call) => call.startsWith("DELETE"))).toEqual([
      "DELETE api.sarvam.ai/voices/delete/v1",
      "DELETE db/storage/v1/object/voice-samples",
      `DELETE db/auth/v1/admin/users/${AAI}`,
    ]);
  }
});

test("keeps the login if the voice couldn't be deleted, so they can try again", async () => {
  sarvam = 500;
  expect(await remove()).toBe(502);
  expect(calls.some((call) => call.includes("/admin/users/"))).toBe(false);
});

test("needs a session", async () => {
  vi.mocked(signedInUser).mockResolvedValue(null);
  expect(await remove()).toBe(401);
  expect(calls).toEqual([]);
});
