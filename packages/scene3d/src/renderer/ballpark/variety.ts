import { fnv1a } from "@blipit/league";

/** Repeatable variety for scenery and spectators. Never touches the game PRNG. */

export const seedOf = (text: string): number => parseInt(fnv1a(text), 16);

/** A number in [0, 1) fixed by a seed and up to two indexes. */
export const pick = (seed: number, index: number, channel = 0): number => {
  let h = (seed ^ Math.imul(index + 1, 0x9e3779b1) ^ Math.imul(channel + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

export const between = (low: number, high: number, amount: number): number =>
  low + (high - low) * amount;

export const choose = <T>(options: readonly T[], amount: number): T =>
  options[Math.min(options.length - 1, Math.floor(amount * options.length))] as T;

/** Picks an index with chance proportional to its weight. */
export const chooseWeighted = (weights: readonly number[], amount: number): number => {
  let left = amount * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < weights.length; i++) {
    left -= weights[i] as number;
    if (left < 0) return i;
  }
  return weights.length - 1;
};
