import { AccessToken, RoomAgentDispatch, RoomConfiguration, TrackSource } from "livekit-server-sdk";
import { isLanguage } from "@/lib/languages";

// shortcut: a shared code instead of accounts, until sign-in and families exist.
export async function POST(request: Request) {
  const { TEST_CALL_CODE, LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!TEST_CALL_CODE) return Response.json({ error: "Test calls are turned off." }, { status: 404 });
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "LiveKit keys are missing on the server." }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  if (body?.code !== TEST_CALL_CODE) return Response.json({ error: "That code isn't right." }, { status: 403 });
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!/^[\p{L}\p{M}\d _-]{1,30}$/u.test(name)) {
    return Response.json({ error: "Enter a name of up to 30 letters or numbers." }, { status: 400 });
  }
  if (!isLanguage(body.language)) return Response.json({ error: "Pick a language." }, { status: 400 });

  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: name,
    name,
    ttl: "10m",
    attributes: { bubble: body.language },
  });
  token.addGrant({
    room: "test-call",
    roomJoin: true,
    canSubscribe: true,
    canPublish: true,
    canPublishSources: [TrackSource.MICROPHONE],
    canPublishData: false,
    canUpdateOwnMetadata: false,
  });
  token.roomConfig = new RoomConfiguration({ agents: [new RoomAgentDispatch({ agentName: "kutumb" })] });
  return Response.json({ url: LIVEKIT_URL, token: await token.toJwt() });
}
