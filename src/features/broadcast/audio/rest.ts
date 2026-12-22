import type { ClipName } from "./clips";

/** Seconds before the same words may be heard from the same person again. */
export const VOICE_REST = 240;

/** Remembers what was said when, so that nobody in the park repeats himself like a recording. */
export interface Rest<T extends string = ClipName> {
  /** Whichever was said longest ago, or null when all of them were said too recently. */
  take(from: readonly T[], when: number): T | null;
  /** Whatever was planned for later than this is not going to be said after all. */
  forgetAfter(now: number): void;
}

export const createRest = <T extends string = ClipName>(seconds = VOICE_REST): Rest<T> => {
  let said = new Map<T, number>();
  const saidAt = (words: T): number => said.get(words) ?? -Infinity;
  return {
    take: (from, when) => {
      if (!from.length) return null;
      const pick = from.reduce((best, next) => (saidAt(next) < saidAt(best) ? next : best));
      if (when - saidAt(pick) < seconds) return null;
      said.set(pick, when);
      return pick;
    },
    forgetAfter: (now) => {
      said = new Map([...said].filter(([, when]) => when <= now));
    },
  };
};
