/** The person who started the call, or whoever has been here longest while they are away. */
export function currentHost(
  starter: string | undefined,
  people: { identity: string; joinedAt: number }[],
): string | undefined {
  if (people.some((p) => p.identity === starter)) return starter;
  return people.toSorted((a, b) => a.joinedAt - b.joinedAt || (a.identity < b.identity ? -1 : 1))[0]?.identity;
}

/** Room metadata. Only the server can write it. */
export type CallState = { host?: string; bubbles: Record<string, string> };

export function readCallState(metadata: string | undefined): CallState {
  return metadata ? JSON.parse(metadata) : { bubbles: {} };
}
