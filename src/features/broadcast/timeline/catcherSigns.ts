import { SHAKES_EVERY, SIGN_SHOWN, SIGNS_FROM } from "@blipit/scene3d/motion/clips/betweenPitcher";
import type { MotionName } from "@blipit/scene3d/motion/types";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

import type { ScriptDraft } from "./scriptDraft";

/** Fingers for each pitch, as catchers have always given them. */
export const FINGERS: Record<PitchType, number> = {
  fastball: 1,
  curveball: 2,
  slider: 3,
  changeup: 4,
};

/** Seconds from one sign of a row to the next. */
export const ROW = 0.5;
/** Seconds between getting down and reaching in: a hand that sets off sooner turns back halfway. */
const SETTLES = 0.4;
/** The longest a catcher is down before the pitcher comes set, unless the signs take longer. */
const SIGNING = 3.4;
/** Seconds between the end of the last sign and the nod. */
const SEEN = 0.05;

interface Sign {
  /** Seconds in the play. */
  at: number;
  fingers: number;
}

export interface SignsAsked {
  /** The pitch that is coming, which is the sign they agree on. */
  pitch: PitchType;
  /** Signs in a row, one of them the real one. Somebody on second looks right in. */
  row: number;
  /** How the pitcher takes it, and when he starts and comes set. */
  answer: MotionName;
  start: number;
  set: number;
  /** Seconds longer than usual that the pitcher reads them. */
  reads: number;
  vary: Cosmetic;
}

/** Every sign in order; the last ends as the pitcher nods. */
const signsFor = (
  { pitch, row, vary }: Pick<SignsAsked, "pitch" | "row" | "vary">,
  { agreed, shakes }: { agreed: number; shakes: number },
): Sign[] => {
  const others = [1, 2, 3, 4].filter((fingers) => fingers !== FINGERS[pitch]);
  const last = agreed - SEEN - SIGN_SHOWN;
  // What he shakes off is another pitch each time, and the one he throws comes last.
  if (shakes > 0) {
    const first = Math.floor(vary.next() * others.length);
    return Array.from({ length: shakes + 1 }, (_, k) => ({
      at: last - (shakes - k) * SHAKES_EVERY,
      fingers: k === shakes ? FINGERS[pitch] : others[(first + k) % others.length],
    }));
  }
  const real = Math.floor(vary.next() * row);
  return Array.from({ length: row }, (_, k) => ({
    at: last - (row - 1 - k) * ROW,
    fingers: k === real ? FINGERS[pitch] : 1 + Math.floor(vary.next() * 4),
  }));
};

/**
 * The catcher gets down and gives the sign for the pitch that is coming, with the mitt hung out as
 * a screen. Returns false when he is still busy, for the caller to get him down.
 */
export const giveSigns = (
  draft: ScriptDraft,
  { answer, start, set, reads, ...asked }: SignsAsked,
): boolean => {
  const catcher = draft.get("C");
  const call = draft.get("P").markerOf(answer, "call");
  const shakes = Math.round(
    (call - draft.get("P").markerOf("pitch_sign_nod", "call")) / SHAKES_EVERY,
  );
  const free = Math.max(0.5, catcher.idleFrom);
  const signs = signsFor(asked, { agreed: start + reads + call, shakes });
  const from = signs[0].at - SIGNS_FROM;
  if (from - SETTLES < free) return false;
  catcher.loop("catcher_crouch", Math.max(free, Math.min(set - SIGNING, from - SETTLES)));
  catcher.play("catcher_signs", from, "catcher_crouch", {
    signs: signs.map(({ at, fingers }) => ({ at: at - from, fingers })),
  });
  return true;
};
