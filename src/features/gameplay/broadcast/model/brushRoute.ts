import { pose } from "./pose";
import { travel } from "./sideline";
import type { AnimatedPlayer, BroadcastPlay, Vec3 } from "./types";

const mark: Vec3 = [0.065, 0, -0.427];

/** Occasionally clean the plate after the hitter reaches first, with no
 * scoring traffic. Approach from the slot and back around the catcher.
 * A change in batting handedness can move the umpire to the other slot. */
export function brushRoute(
  umpire: AnimatedPlayer,
  { play, progress: p }: { play: BroadcastPlay; progress: number },
) {
  if (
    (play.kind !== "single" && play.kind !== "walk") ||
    play.after.pitchKey % 4 !== 0 ||
    play.before.score[play.before.atBat] !== play.after.score[play.before.atBat]
  )
    return;
  const old = play.before.players.find((a) => a.role === "umpire");
  const next = play.after.players.find((a) => a.role === "umpire");
  if (!old || !next) return;
  if (p < 0.073 || p > 0.674) {
    const start = p < 0.073;
    return pose(start ? old : next, {
      motion: "reset-stance",
      motionProgress: start ? (0.49 * p) / 0.073 : 0.49 + (0.51 * (p - 0.674)) / 0.326,
    });
  }
  if (p < 0.257 || p > 0.488) {
    const approach = p < 0.257;
    const slot = approach ? old : next;
    const step = approach ? (p - 0.073) / 0.184 : (0.674 - p) / 0.186;
    return travel(
      umpire,
      slot.position,
      mark,
      step,
      "walk",
      -Math.sign(slot.position[0]) * 0.81,
      false,
      { start: 0.18, stop: 0.21, fromHeading: 0, toHeading: 0 },
    );
  }
  const stand = pose(umpire, {
    position: mark,
    motion: "reset-stance",
    motionProgress: 0.49,
    facing: [mark[0], 0, 1],
  });
  return { ...stand, routine: { kind: "brush" as const, time: (p - 0.257) / 0.231 } };
}
