import { fnv1a } from "@storage/hash";

/** A source of numbers in [0, 1). */
export type Roll = () => number;

/**
 * The private random numbers of one ball in play.
 *
 * A ball in play takes a single draw from the game's sequence and uses it as
 * `playSeed`. Everything else comes from streams named here, so adding a roll to
 * one fielder never disturbs another fielder, or the rest of the game.
 */
export type PlayRng = (stream: string) => Roll;

const hashToUint = (text: string): number => parseInt(fnv1a(text), 16) >>> 0;

/** A mulberry32 stream that leaves the game's own generator alone. */
export const createStream = (seed: number): Roll => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const createPlayRng =
  (playSeed: number): PlayRng =>
  (stream) =>
    createStream(hashToUint(`${playSeed >>> 0}:${stream}`));

/** Roughly normal, mean 0 and standard deviation 1, never beyond ±3.47. */
export const rollBell = (roll: Roll): number =>
  (roll() + roll() + roll() + roll() - 2) * 1.7320508075688772;
