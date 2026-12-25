import { RoomServiceClient, TokenVerifier, TrackSource } from "livekit-server-sdk";
import { currentHost, readCallState } from "./host";

export const MAX_PEOPLE = 6;

/** Each family has one room, so it can only have one call at a time. */
export const roomOf = (familyId: string) => `family-${familyId}`;

/** What someone may do. Waiting people listen only, and nobody can move themselves or fake a transcript. */
export const permissions = (placed: boolean) => ({
  canSubscribe: true,
  canPublish: placed,
  canPublishSources: [TrackSource.MICROPHONE],
  canPublishData: false,
});

export function livekit() {
  const { LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET } = process.env;
  if (!LIVEKIT_URL || !LIVEKIT_API_KEY || !LIVEKIT_API_SECRET) throw new Error("LiveKit keys are missing on the server.");
  return {
    url: LIVEKIT_URL,
    key: LIVEKIT_API_KEY,
    secret: LIVEKIT_API_SECRET,
    service: new RoomServiceClient(LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET),
  };
}

export async function loadCall(service: RoomServiceClient, room: string) {
  const [found] = await service.listRooms([room]);
  const everyone = found ? await service.listParticipants(room) : [];
  return {
    state: readCallState(found?.metadata),
    people: everyone
      .filter((p) => p.kind === 0) // 0 is a person, not an agent
      .map((p) => ({ identity: p.identity, name: p.name, joinedAt: Number(p.joinedAt) })),
  };
}

/** The call this person is hosting, or the refusal to send back. They prove who they are with the token they joined with. */
export async function hostedCall(token: unknown) {
  const { key, secret, service } = livekit();
  const caller = await new TokenVerifier(key, secret).verify(String(token)).catch(() => null);
  const room = caller?.video?.room;
  if (!caller?.sub || !room) {
    return Response.json({ error: "Join the call again to do that." }, { status: 401 });
  }
  const { state, people } = await loadCall(service, room);
  if (currentHost(state.host, people) !== caller.sub) {
    return Response.json({ error: "Only the host can do that." }, { status: 403 });
  }
  return { service, room, state, people };
}
