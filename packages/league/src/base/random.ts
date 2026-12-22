/**
 * A run of numbers from 0 up to 1 that depends only on the seed (mulberry32). The same steps as
 * the app's `rng.ts`, but apart from it, so making teams or a schedule never moves a game's dice.
 */
export function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
