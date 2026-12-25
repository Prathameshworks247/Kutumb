import { AccessToken, RoomAgentDispatch, RoomServiceClient } from "livekit-server-sdk";
import { loadCall, MAX_PEOPLE, permissions, ROOM } from "@/lib/call-server";
import { isLanguage } from "@/lib/languages";
import { signedInUser } from "@/lib/signed-in-user";

// shortcut: anyone who can sign in may join this one call, until families exist.
export async function POST(request: Request) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "LiveKit keys are missing on the server." }, { status: 500 });
  }

  const user = await signedInUser(request);
  if (!user) return Response.json({ error: "Sign in again to join." }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!isLanguage(body?.language)) return Response.json({ error: "Pick a language." }, { status: 400 });

  const service = new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
  const { state, people } = await loadCall(service);
  if (people.some((p) => p.identity === user.id)) {
    return Response.json({ error: "You are already in this call on another device or tab." }, { status: 409 });
  }
  if (people.length >= MAX_PEOPLE) {
    return Response.json({ error: `This call is full (${MAX_PEOPLE} people).` }, { status: 409 });
  }

  // The first person starts the call and picks their own bubble. Others wait, unless they are coming back.
  let bubble = state.bubbles[user.id];
  if (people.length === 0) {
    bubble = body.language;
    await service.createRoom({ name: ROOM, agents: [new RoomAgentDispatch({ agentName: "kutumb" })] });
    await service.updateRoomMetadata(ROOM, JSON.stringify({ host: user.id, bubbles: { [user.id]: bubble } }));
  }

  const token = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
    identity: user.id,
    name: user.name,
    ttl: "6h", // also proves who is asking when the host moves people
    attributes: bubble ? { bubble } : {},
  });
  token.addGrant({ room: ROOM, roomJoin: true, canUpdateOwnMetadata: false, ...permissions(Boolean(bubble)) });
  return Response.json({ url: LIVEKIT_URL, token: await token.toJwt() });
}
