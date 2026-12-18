/** Shared identity for an ephemeral event and its projected playback frame. */
export const broadcastEventKey = (
  gameId: string | undefined,
  teams: readonly string[],
  sequence: number,
): string => `${gameId ?? teams.join(":")}:${sequence}`;
