import { AccessToken, RoomServiceClient } from "livekit-server-sdk";
import { beforeEach, expect, test, vi } from "vitest";
import { POST } from "./route";

process.env.LIVEKIT_URL = "ws://localhost:1";
process.env.LIVEKIT_API_KEY = "key";
process.env.LIVEKIT_API_SECRET = "a-secret-that-is-at-least-32-characters";

const update = vi.spyOn(RoomServiceClient.prototype, "updateParticipant").mockResolvedValue({} as never);
const remember = vi.spyOn(RoomServiceClient.prototype, "updateRoomMetadata").mockResolvedValue({} as never);
const metadata = JSON.stringify({ host: "aai", bubbles: { aai: "mr-IN" } });
vi.spyOn(RoomServiceClient.prototype, "listRooms").mockResolvedValue([{ metadata }] as never);
const present = vi.spyOn(RoomServiceClient.prototype, "listParticipants");
const here = (...names: string[]) =>
  present.mockResolvedValue(names.map((identity, i) => ({ identity, kind: 0, joinedAt: BigInt(i) })) as never);

async function move(caller: string, identity: string, bubble: string, room = "test-call", secret?: string) {
  const token = new AccessToken("key", secret ?? process.env.LIVEKIT_API_SECRET, { identity: caller });
  token.addGrant({ room, roomJoin: true });
  const body = JSON.stringify({ token: await token.toJwt(), identity, bubble });
  return (await POST(new Request("http://x", { method: "POST", body }))).status;
}

beforeEach(() => {
  vi.clearAllMocks();
  here("rohan", "aai");
});

test("the host places someone, and the room remembers it", async () => {
  expect(await move("aai", "rohan", "en-IN")).toBe(200);
  expect(JSON.parse(remember.mock.calls[0][1]).bubbles).toEqual({ aai: "mr-IN", rohan: "en-IN" });
  expect(update.mock.calls[0][2]).toMatchObject({ attributes: { bubble: "en-IN" }, permission: { canPublish: true } });
});

test("nobody else can move people, not even themselves", async () => {
  expect(await move("rohan", "rohan", "en-IN")).toBe(403);
  expect(await move("aai", "rohan", "en-IN", "other-room")).toBe(401);
  expect(await move("aai", "rohan", "en-IN", "test-call", "somebody-elses-secret-0123456789abc")).toBe(401);
  expect(update).not.toHaveBeenCalled();
});

test("rejects unknown languages and people who left", async () => {
  expect(await move("aai", "rohan", "fr-FR")).toBe(400);
  expect(await move("aai", "gone", "en-IN")).toBe(404);
  expect(update).not.toHaveBeenCalled();
});

test("host rights pass to whoever has been here longest", async () => {
  here("rohan", "meera");
  expect(await move("meera", "rohan", "en-IN")).toBe(403);
  expect(await move("rohan", "meera", "hi-IN")).toBe(200);
});
