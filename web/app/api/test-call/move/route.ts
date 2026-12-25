import { RoomServiceClient, TokenVerifier } from "livekit-server-sdk";
import { loadCall, permissions, ROOM } from "@/lib/call-server";
import { currentHost } from "@/lib/host";
import { isLanguage } from "@/lib/languages";

/** The host puts someone in a bubble. The caller proves who they are with the token they joined with. */
export async function POST(request: Request) {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) {
    return Response.json({ error: "LiveKit keys are missing on the server." }, { status: 500 });
  }

  const body = await request.json().catch(() => null);
  const caller = await new TokenVerifier(LIVEKIT_API_KEY, LIVEKIT_API_SECRET)
    .verify(String(body?.token))
    .catch(() => null);
  if (!caller?.sub || caller.video?.room !== ROOM) {
    return Response.json({ error: "Join the call again to move people." }, { status: 401 });
  }
  if (!isLanguage(body.bubble)) return Response.json({ error: "Pick a language." }, { status: 400 });

  const service = new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET);
  const { state, people } = await loadCall(service);
  if (currentHost(state.host, people) !== caller.sub) {
    return Response.json({ error: "Only the host can move people." }, { status: 403 });
  }
  if (!people.some((p) => p.identity === body.identity)) {
    return Response.json({ error: "They have left the call." }, { status: 404 });
  }

  // The room remembers first, so someone who refreshes now still lands in the new bubble.
  const bubbles = { ...state.bubbles, [body.identity]: body.bubble };
  await service.updateRoomMetadata(ROOM, JSON.stringify({ ...state, bubbles }));
  await service.updateParticipant(ROOM, body.identity, {
    attributes: { bubble: body.bubble },
    permission: permissions(true),
  });
  return Response.json({ ok: true });
}
