import { cos, exp, log, PI } from "../math";

/** Mixes one 32-bit number into another so that neighbors end up far apart. */
const mix = (hash: number, value: number): number => {
  let k = Math.imul(value, 0xcc9e2d51);
  k = (k << 15) | (k >>> 17);
  const h = hash ^ Math.imul(k, 0x1b873593);
  return (Math.imul((h << 13) | (h >>> 19), 5) + 0xe6546b64) | 0;
};
const finish = (hash: number): number => {
  let h = hash;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
};

export type DrawKey = readonly (string | number)[];

/**
 * A number from 0 up to 1, looked up by what it is for. There is no stream to advance or save:
 * the same key always gives the same number, and a new kind of draw leaves every other one alone.
 */
export const draw = (seed: number, key: DrawKey): number => {
  let h = mix(0x9747b28c, seed | 0);
  for (const part of key) {
    if (typeof part === "number") h = mix(h, part | 0);
    else for (let i = 0; i < part.length; i++) h = mix(h, part.charCodeAt(i));
    h = mix(h, 0x5f);
  }
  return finish(h) / 4294967296;
};

/** Turns two even draws from 0 up to 1 into one from the bell curve with mean 0 and spread 1. */
export const bell = (u: number, v: number): number => Math.sqrt(-2 * log(1 - u)) * cos(2 * PI * v);

/** Share of the bell curve below `x`, to the fourth decimal (Abramowitz and Stegun 26.2.17). */
export const under = (x: number): number => {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail =
    0.3989422804 *
    exp((-x * x) / 2) *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
};

/** A draw from the bell curve with mean 0 and spread 1. */
export const drawNormal = (seed: number, key: DrawKey): number =>
  bell(draw(seed, [...key, "u"]), draw(seed, [...key, "v"]));

export type Dice = {
  chance: (...key: DrawKey) => number;
  normal: (...key: DrawKey) => number;
};
/** Dice for one pitch. */
export const diceFor = (seed: number, pitchNo: number): Dice => ({
  chance: (...key) => draw(seed, [pitchNo, ...key]),
  normal: (...key) => drawNormal(seed, [pitchNo, ...key]),
});
