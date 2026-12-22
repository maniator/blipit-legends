import { fnv1a } from "@storage/hash";

/** The fielding rating of an average player, on the 0-100 scale. */
export const AVERAGE_FIELDING = 60;

/**
 * The fielding rating a player has until someone sets one. It depends only on the
 * player's ID, so it never changes on its own: between 38 and 82, most often near 60.
 */
export const estimatedFielding = (playerId: string): number => {
  if (!playerId) return AVERAGE_FIELDING;
  const hash = parseInt(fnv1a(`fielding:${playerId}`), 16) >>> 0;
  return 38 + (hash % 23) + (Math.floor(hash / 23) % 23);
};
