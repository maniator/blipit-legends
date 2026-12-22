/** How clapping hands move. 0 is hands together, 1 is as wide as they go. */

export const ease = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Another number from 0 to 1 for the same person. */
export const own = (k: number, n: number): number => (k * (7.31 + n * 3.17) + n * 0.37) % 1;

/**
 * How far apart the hands are through one clap, from 0 to 1: they stay together for a moment, drift
 * open, and are thrown shut faster and faster.
 */
const stroke = (phase: number): number => {
  const [held, widest] = [0.17, 0.62];
  if (phase < held) return 0;
  if (phase < widest) return 1 - (1 - (phase - held) / (widest - held)) ** 2;
  return 1 - ((phase - widest) / (1 - widest)) ** 2.4;
};

/**
 * Applause, everyone in their own way: brisk little pats or slow wide claps, no two the same size,
 * at a pace that wanders, slows as they tire, and now and then stops for a breath.
 */
export const applause = (t: number, k: number): number => {
  const keen = own(k, 1);
  const tires = 2.5 + 7 * own(k, 2);
  const spent = Math.max(0, t - tires);
  const paced = t - 0.3 * (spent + Math.exp(-spent) - 1);
  const count = own(k, 4) + paced * (2.3 + 1.9 * keen) + 0.35 * Math.sin(t * (0.6 + own(k, 3)) + k * 40); // prettier-ignore
  const n = Math.floor(count);
  // The faster somebody claps, the less room their hands have.
  const uneven = 0.75 + 0.25 * ((n * 0.618 + k * 13.7) % 1);
  const width = (1 - 0.6 * keen) * uneven * (1 - 0.35 * ease(spent / 4));
  const bout = 7 + 9 * own(k, 5);
  const into = (t + own(k, 6) * bout) % bout;
  const pause = own(k, 7) < 0.5 ? 0.9 : 0;
  const breath = pause ? ease(into / 0.3) * (1 - ease((into - bout + pause + 0.3) / 0.3)) : 1;
  return stroke(count - n) * width * (0.12 + 0.88 * breath);
};

/** Most claps it takes for everyone to join in; in a tune of a few bars they are quicker. */
const JOINING = 6;

/** The first clap this person takes part in. Nearly half are there from the start. */
export const firstClap = (k: number, claps: number): number =>
  Math.max(0, Math.ceil(((own(k, 6) - 0.45) / 0.55) * Math.min(JOINING, Math.floor(claps / 3))));

/** Seconds around a beat for which hands stay together, and then take to open. */
const [CONTACT, OPENING] = [0.027, 0.24];

/** Clapping along at `time` on these beats: together, but never as one. Beats must be in order. */
export const onTheBeat = (time: number, k: number, claps: readonly number[]): number => {
  // Most are within a few hundredths of a second of the beat, with some stragglers.
  const t = time - (((k * 7.3) % 1) - 0.5) * 0.085 - 0.02 * Math.sin(time * 0.8 + k * 30);
  let next = 0;
  for (let end = claps.length; next < end; ) {
    const middle = (next + end) >> 1;
    if (claps[middle]! < t) next = middle + 1;
    else end = middle;
  }
  // Quick claps leave less time, so hands fly apart faster instead of hardly parting.
  const opening = Math.min(OPENING, ((claps[next] ?? 1e9) - (claps[next - 1] ?? -1e9)) * 0.55);
  const opened = (n: number): number => {
    const at = claps[n];
    // Now and then somebody loses the beat and misses one.
    if (at === undefined || n < firstClap(k, claps.length) || (own(k, 5) + n * 0.618) % 1 < 0.08)
      return 1;
    return ease((Math.abs(t - at) - CONTACT) / opening);
  };
  const apart = Math.min(opened(next - 1), opened(next));
  // Through a longer rest the hands sink back instead of staying up wide.
  const rest = Math.min(t - (claps[next - 1] ?? -9), (claps[next] ?? 1e9) - t);
  return apart * (0.55 + 0.45 * own(k, 7)) * (1 - 0.4 * ease((rest - 0.35) / 0.4));
};
