import { AccessToken, RoomAgentDispatch, RoomServiceClient } from "livekit-server-sdk";
import { loadCall, MAX_PEOPLE, permissions, ROOM } from "@/lib/call-server";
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

  const service = new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
  const { state, people } = await loadCall(service);
  if (people.some((p) => p.identity === name)) {
    return Response.json({ error: `${name} is already in this call. Use another name.` }, { status: 409 });
  }
  if (people.length >= MAX_PEOPLE) {
    return Response.json({ error: `This call is full (${MAX_PEOPLE} people).` }, { status: 409 });
  }

  // The first person starts the call and picks their own bubble. Others wait, unless they are coming back.
  let bubble = state.bubbles[name];
  if (people.length === 0) {
    bubble = body.language;
    await service.createRoom({ name: ROOM, agents: [new RoomAgentDispatch({ agentName: "kutumb" })] });
    await service.updateRoomMetadata(ROOM, JSON.stringify({ host: name, bubbles: { [name]: bubble } }));
  }

  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: name,
    name,
    ttl: "6h", // also proves who is asking when the host moves people
    attributes: bubble ? { bubble } : {},
  });
  token.addGrant({ room: ROOM, roomJoin: true, canUpdateOwnMetadata: false, ...permissions(Boolean(bubble)) });
  return Response.json({ url: LIVEKIT_URL, token: await token.toJwt() });
}
