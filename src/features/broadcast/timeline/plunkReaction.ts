import type { MotionName } from "@blipit/scene3d/motion/types";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import type { PlunkedPart } from "./plunk";

/** How a hitter takes it when a pitch gets them. */
export type PlunkReaction = Extract<MotionName, `bat_plunked_${string}`>;

const REACTIONS: Record<PlunkReaction, true> = {
  bat_plunked_high: true,
  bat_plunked_low: true,
  bat_plunked_arm: true,
  bat_plunked_tough: true,
  bat_plunked_stare: true,
  bat_plunked_hop: true,
  bat_plunked_knee: true,
  bat_plunked_fall: true,
  bat_plunked_fired: true,
};
/** Those that end on the ground or on a knee. */
export const GOES_DOWN: ReadonlySet<MotionName> = new Set(["bat_plunked_fall", "bat_plunked_knee"]);
export const isPlunkReaction = (motion: MotionName): motion is PlunkReaction => motion in REACTIONS;

type Odds = Partial<Record<PlunkReaction, number>>;

/**
 * How often each is seen, by where the ball got them. Nobody publishes such numbers. Weighed from
 * written accounts and photographs: most walk it off, hands and arms get shaken, legs give way now
 * and then, and some end up on the ground.
 */
const ODDS: Record<PlunkedPart, Odds> = {
  // Through the upper arm the ribs behind it feel it as well.
  arm: {
    bat_plunked_arm: 5,
    bat_plunked_high: 2,
    bat_plunked_tough: 2.5,
    bat_plunked_stare: 1.5,
    bat_plunked_fall: 1.2,
  },
  trunk: {
    bat_plunked_high: 5,
    bat_plunked_tough: 2.5,
    bat_plunked_stare: 2,
    bat_plunked_fall: 1.5,
  },
  thigh: { bat_plunked_low: 5, bat_plunked_tough: 2, bat_plunked_knee: 1.5, bat_plunked_fall: 1 },
  shin: { bat_plunked_hop: 5, bat_plunked_low: 2, bat_plunked_knee: 2.5 },
};

/** Metres a second, 78 and 96 mph: from a pitch that stings to one that hurts for a week. */
const SLOW = 35;
const HARD = 43;

/** From the seventh inning on, in a game within two runs, first base is worth a bruise. */
const isLateAndClose = ({ before: { inning, score } }: PitchEvent): boolean =>
  inning >= 7 && Math.abs(score[0] - score[1]) <= 2;

interface Blow {
  part: PlunkedPart;
  /** On the leg or arm away from the mound. */
  back: boolean;
  speed: number;
  batterId: string | null;
  /** Whether they have to stay on their feet. */
  upright: boolean;
}

/**
 * Which way they take it. The part comes first; a harder pitch makes hiding it rarer and going down
 * likelier; and people have tempers, so the same hitter tends to do the same again.
 */
export const reactionTo = (
  event: PitchEvent,
  { part, back, speed, batterId, upright }: Blow,
): PlunkReaction => {
  const temper = cosmeticFor(`temper:${batterId}`);
  const [stoic, cross, proud] = [temper.range(0.3, 2), temper.range(0.2, 2.2), temper.next()];
  const hard = Math.max(0, Math.min(1, (speed - SLOW) / (HARD - SLOW)));
  const leans: Odds = {
    bat_plunked_tough: stoic * (1.6 - hard),
    bat_plunked_stare: cross * (0.6 + 0.8 * hard),
    bat_plunked_knee: 0.4 + 1.2 * hard,
    bat_plunked_fall: 0.4 + 1.2 * hard,
  };
  const odds: Odds = { ...ODDS[part] };
  const above = part === "arm" || part === "trunk";
  if (above && isLateAndClose(event)) odds.bat_plunked_fired = 4 * proud;
  // They hop on the back leg and nurse the front elbow.
  if (back) {
    delete odds.bat_plunked_hop;
    delete odds.bat_plunked_arm;
  }
  if (upright) for (const motion of GOES_DOWN) delete odds[motion as PlunkReaction];
  const weighed = (Object.entries(odds) as [PlunkReaction, number][]).map(
    ([motion, weight]) => [motion, weight * (leans[motion] ?? 1)] as const,
  );
  const total = weighed.reduce((sum, [, weight]) => sum + weight, 0);
  const { gameInstanceId = "" } = event.before;
  let left = cosmeticFor(`plunked:${gameInstanceId}:${event.seq}:${batterId}`).next() * total;
  return (weighed.find(([, weight]) => (left -= weight) < 0) ?? weighed[0])[0];
};
