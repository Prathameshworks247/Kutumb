import { hostedCall, permissions } from "@/lib/call-server";
import { isLanguage } from "@/lib/languages";

/** The host puts someone in a bubble. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isLanguage(body?.bubble)) return Response.json({ error: "Pick a language." }, { status: 400 });
  const call = await hostedCall(body.token);
  if (call instanceof Response) return call;
  const { service, room, state, people } = call;
  if (!people.some((p) => p.identity === body.identity)) {
    return Response.json({ error: "They have left the call." }, { status: 404 });
  }

  // The room remembers first, so someone who refreshes now still lands in the new bubble.
  const bubbles = { ...state.bubbles, [body.identity]: body.bubble };
  await service.updateRoomMetadata(room, JSON.stringify({ ...state, bubbles }));
  await service.updateParticipant(room, body.identity, {
    attributes: { bubble: body.bubble },
    permission: permissions(true),
  });
  return Response.json({ ok: true });
}
