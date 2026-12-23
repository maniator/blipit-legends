import { SHAKES_EVERY, SIGNS_FROM } from "@blipit/scene3d/motion/clips/betweenPitcher";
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

/** Fewest signs that hide one, and the seconds from each to the next: hurried, and at leisure. */
export const ROW = { least: 3, quick: 0.36, slow: 0.52 };
/** Seconds of a fist between two signs. */
const FIST = 0.1;
/** Seconds that a sign on its own is held. */
const HELD = { least: 0.5, most: 0.85 };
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
  /** Seconds that they are out. */
  shown: number;
}

export interface SignsAsked {
  /** The pitch that is coming, which is the sign they agree on. */
  pitch: PitchType;
  /** Signs in a row, one of them the real one. Somebody on second looks right in. */
  row: number;
  /** Seconds from one of them to the next. */
  every: number;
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
  { pitch, row, every, vary }: Pick<SignsAsked, "pitch" | "row" | "every" | "vary">,
  { agreed, shakes }: { agreed: number; shakes: number },
): Sign[] => {
  const others = [1, 2, 3, 4].filter((fingers) => fingers !== FINGERS[pitch]);
  const end = agreed - SEEN;
  const held = (most = HELD.most): number => vary.range(HELD.least, most);
  // What he shakes off is another pitch each time, and the one he throws comes last.
  if (shakes > 0) {
    const first = Math.floor(vary.next() * others.length);
    return Array.from({ length: shakes + 1 }, (_, k) => {
      const shown = held(SHAKES_EVERY - 0.35);
      const fingers = k === shakes ? FINGERS[pitch] : others[(first + k) % others.length];
      return { at: end - (shakes - k) * SHAKES_EVERY - shown, fingers, shown };
    });
  }
  if (row === 1) {
    const shown = held();
    return [{ at: end - shown, fingers: FINGERS[pitch], shown }];
  }
  const real = Math.floor(vary.next() * row);
  return Array.from({ length: row }, (_, k) => ({
    at: end - (row - k) * every + FIST,
    fingers: k === real ? FINGERS[pitch] : 1 + Math.floor(vary.next() * 4),
    shown: every - FIST,
  }));
};

/**
 * The catcher gets down and gives the sign for the pitch that is coming, with the mitt hung out as
 * a screen. Without the time for it he is at least down when the pitcher looks in. Returns false when
 * he is still busy, for the caller to get him down.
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
  const down = Math.max(free, set - SIGNING);
  // A bare sign with somebody looking right at it would give the pitch away.
  if (asked.row === 0) {
    if (down > start + reads + call) return false;
    catcher.loop("catcher_crouch", down);
    return true;
  }
  const signs = signsFor(asked, { agreed: start + reads + call, shakes });
  const from = signs[0].at - SIGNS_FROM;
  if (from - SETTLES < free) {
    if (down > start + reads + call) return false;
    catcher.loop("catcher_crouch", down);
    return true;
  }
  catcher.loop("catcher_crouch", Math.min(down, from - SETTLES));
  catcher.play("catcher_signs", from, "catcher_crouch", {
    signs: signs.map((sign) => ({ ...sign, at: sign.at - from })),
  });
  return true;
};
