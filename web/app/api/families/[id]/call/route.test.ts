import { RoomServiceClient } from "livekit-server-sdk";
import { expect, test, vi } from "vitest";
import { signedInUser } from "@/lib/signed-in-user";
import { GET, POST } from "./route";

process.env.LIVEKIT_URL = "ws://localhost:1";
process.env.LIVEKIT_API_KEY = "key";
process.env.LIVEKIT_API_SECRET = "a-secret-that-is-at-least-32-characters";

vi.mock("@/lib/signed-in-user");
vi.spyOn(RoomServiceClient.prototype, "listRooms").mockResolvedValue([]);
const create = vi.spyOn(RoomServiceClient.prototype, "createRoom").mockResolvedValue({} as never);
vi.spyOn(RoomServiceClient.prototype, "updateRoomMetadata").mockResolvedValue({} as never);

const aai = { id: "aai", name: "आई", hasVoice: true, families: ["patil"] };
const params = (id: string) => ({ params: Promise.resolve({ id }) });
async function start(user: typeof aai | null, family: string) {
  vi.mocked(signedInUser).mockResolvedValue(user);
  const body = JSON.stringify({ language: "mr-IN" });
  return (await POST(new Request("http://x", { method: "POST", body }), params(family))).status;
}

test("only relatives with a voice get into a family's call", async () => {
  expect(await start(null, "patil")).toBe(401);
  expect(await start(aai, "someone-else")).toBe(404);
  expect((await GET(new Request("http://x"), params("someone-else"))).status).toBe(404);
  expect(await start({ ...aai, hasVoice: false }, "patil")).toBe(403);
  expect(create).not.toHaveBeenCalled();
  expect(await start(aai, "patil")).toBe(200);
  expect(create.mock.calls[0][0].name).toBe("family-patil");
});
