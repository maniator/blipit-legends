import { fnv1a } from "@storage/hash";

/** Presentation-only variety. Never touches the game PRNG. */

/** Stable value in [0, 1) for a piece of text. */
export const unitFrom = (text: string): number => parseInt(fnv1a(text), 16) / 0x100000000;

/** Stable index in [0, length) for a piece of text. */
export const indexFrom = (text: string, length: number): number =>
  Math.floor(unitFrom(text) * length);

/** Repeatable stream of values in [0, 1), started from a piece of text. */
export const createNoise = (seed: string): (() => number) => {
  let state = parseInt(fnv1a(seed), 16) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
};

/**
 * Chooses from a pool so that everything is heard once before anything returns, and the next
 * round never opens with something from the end of the last one.
 */
export const createRotation = <T extends { id: string }>(seed: string) => {
  const plays = new Map<string, number>();
  let recent: string[] = [];
  return (pool: readonly T[]): T => {
    const fewest = Math.min(...pool.map((item) => plays.get(item.id) ?? 0));
    const fresh = pool.filter((item) => (plays.get(item.id) ?? 0) === fewest);
    const rested = fresh.filter((item) => !recent.includes(item.id));
    const candidates = rested.length > 0 ? rested : fresh;
    const order = (item: T) => unitFrom(`${seed}|${fewest}|${item.id}`);
    const pick = candidates.reduce((best, item) => (order(item) < order(best) ? item : best));
    plays.set(pick.id, fewest + 1);
    recent = [...recent, pick.id].slice(-Math.max(1, Math.floor(pool.length / 3)));
    return pick;
  };
};
