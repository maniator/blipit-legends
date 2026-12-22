import { fnv1a } from "@storage/hash";

/**
 * A private random stream for one pitch, derived from the game's seed and the pitch's key.
 *
 * It must stay separate from `@shared/utils/rng`: that module's generator records its
 * position globally and saves it, so a single draw there would change every later result
 * of a seeded game.
 */
export const createPitchStream = (seed: number, pitchKey: number): (() => number) => {
  let a = parseInt(fnv1a(`${seed}:pitch-location:v1:${pitchKey}`), 16);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
