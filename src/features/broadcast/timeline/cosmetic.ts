import { fnv1a } from "@storage/hash";

/**
 * Deterministic variety for presentation only. Seeded from stable text, never from the game
 * PRNG, so what a play looks like can neither read nor disturb what happens in the game.
 */
export interface Cosmetic {
  /** 0 ≤ n < 1 */
  next(): number;
  range(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  chance(probability: number): boolean;
}

export const cosmeticFor = (key: string): Cosmetic => {
  let a = parseInt(fnv1a(key), 16) >>> 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    pick: (items) => items[Math.floor(next() * items.length)],
    chance: (probability) => next() < probability,
  };
};

/** Personal style value in 0–1 that never changes for a player. */
export const styleOf = (playerId: string | null): number =>
  cosmeticFor(`style:${playerId ?? "unknown"}`).next();

/** Height relative to the 1.83 m reference athlete. */
export const heightScaleOf = (playerId: string | null): number =>
  0.955 + 0.09 * cosmeticFor(`height:${playerId ?? "unknown"}`).next();

/** Tells people apart who have no id, such as the two third-base coaches. */
export const personOf = (someone: {
  playerId: string | null;
  team: 0 | 1 | null;
  role: string;
}): string => someone.playerId ?? `${someone.team}:${someone.role}`;
