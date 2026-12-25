import { AccessToken, RoomAgentDispatch } from "livekit-server-sdk";
import { livekit, loadCall, MAX_PEOPLE, permissions, roomOf } from "@/lib/call-server";
import { isLanguage } from "@/lib/languages";
import { signedInUser } from "@/lib/signed-in-user";

type Context = RouteContext<"/api/families/[id]/call">;

/** Signed in, and in this family. */
async function member(request: Request, { params }: Context) {
  const { id } = await params;
  const user = await signedInUser(request);
  if (!user) return Response.json({ error: "Sign in again." }, { status: 401 });
  if (!user.families.includes(id)) return Response.json({ error: "You aren't in this family." }, { status: 404 });
  return { user, room: roomOf(id) };
}

/** Who is in the family's call right now. Nobody means there is no call. */
export async function GET(request: Request, context: Context) {
  const caller = await member(request, context);
  if (caller instanceof Response) return caller;
  const { people } = await loadCall(livekit().service, caller.room);
  return Response.json({ people: people.map((p) => p.name) });
}

/** Starts the family's call, or joins the one that is running. */
export async function POST(request: Request, context: Context) {
  const caller = await member(request, context);
  if (caller instanceof Response) return caller;
  const { user, room } = caller;
  if (!user.hasVoice) return Response.json({ error: "Record your voice first." }, { status: 403 });

  const { url, key, secret, service } = livekit();
  const { state, people } = await loadCall(service, room);
  if (people.some((p) => p.identity === user.id)) {
    return Response.json({ error: "You are already in this call on another device or tab." }, { status: 409 });
  }
  if (people.length >= MAX_PEOPLE) {
    return Response.json({ error: `This call is full (${MAX_PEOPLE} people).` }, { status: 409 });
  }

  // The first person starts the call and picks their own bubble. Others wait, unless they are coming back.
  // shortcut: two people starting in the same second both get a bubble, and the later one is host. Lock it if that confuses anyone.
  let bubble = state.bubbles[user.id];
  if (people.length === 0) {
    const body = await request.json().catch(() => null);
    if (!isLanguage(body?.language)) {
      return Response.json({ error: "That call has ended. Pick a language to start a new one." }, { status: 400 });
    }
    bubble = body.language;
    await service.createRoom({ name: room, agents: [new RoomAgentDispatch({ agentName: "kutumb" })] });
    await service.updateRoomMetadata(room, JSON.stringify({ host: user.id, bubbles: { [user.id]: bubble } }));
  }

  const token = new AccessToken(key, secret, {
    identity: user.id,
    name: user.name,
    ttl: "6h", // also proves who is asking when the host moves people
    attributes: bubble ? { bubble } : {},
  });
  token.addGrant({ room, roomJoin: true, canUpdateOwnMetadata: false, ...permissions(Boolean(bubble)) });
  return Response.json({ url, token: await token.toJwt() });
}
