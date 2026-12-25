import { RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { readCallState } from "./host";

// shortcut: one shared room, with its host and bubbles in room metadata, until calls live in Postgres.
export const ROOM = "test-call";
export const MAX_PEOPLE = 6;

/** What someone may do. Waiting people listen only, and nobody can move themselves or fake a transcript. */
export const permissions = (placed: boolean) => ({
  canSubscribe: true,
  canPublish: placed,
  canPublishSources: [TrackSource.MICROPHONE],
  canPublishData: false,
});

export async function loadCall(service: RoomServiceClient) {
  const [room] = await service.listRooms([ROOM]);
  const everyone = room ? await service.listParticipants(ROOM) : [];
  return {
    state: readCallState(room?.metadata),
    people: everyone
      .filter((p) => p.kind === 0) // 0 is a person, not an agent
      .map((p) => ({ identity: p.identity, joinedAt: Number(p.joinedAt) })),
  };
}
