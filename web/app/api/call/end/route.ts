import { hostedCall } from "@/lib/call-server";

/** The host ends the call for everyone. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const call = await hostedCall(body?.token);
  if (call instanceof Response) return call;
  await call.service.deleteRoom(call.room);
  return Response.json({ ok: true });
}
