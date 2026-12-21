import { REST_SKELETON, solvePose } from "@feat/broadcast/motion";
import { jointPositions } from "@feat/broadcast/motion/solver";
import type { BodyPose } from "@feat/broadcast/motion/types";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { ActorSegment, ActorTrack, Pacing, PlayScript } from "@feat/broadcast/timeline/types";

import { playGame } from "@test/helpers/broadcast";

/** Every play of a complete simulated game, each picked up where the one before left off. */
export const filmGame = (
  seed: number,
  pacing: Exclude<Pacing, "instant"> = "realistic",
): PlayScript[] => {
  let stage: Stage | null = null;
  return playGame(seed).events.map((event) => {
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    return script;
  });
};

export const isShown = ({ visible }: ActorTrack, t: number): boolean =>
  t >= visible[0] && t <= visible[1];

/** What someone is in the middle of doing. */
export const segmentAt = ({ segments }: ActorTrack, t: number): ActorSegment =>
  segments.filter((s) => s.t0 <= t).pop() ?? segments[0];

/** Joints as they are drawn, not as the motion asked for them. */
export const jointsOf = (pose: BodyPose): ReturnType<typeof jointPositions> =>
  jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);

/** Names a moment so that it can be found again. */
export const label = ({ event }: PlayScript, who: string, t: number): string =>
  `#${event.seq} ${who} at ${t.toFixed(1)}`;

/** Signed difference between two headings, in degrees. */
export const degreesBetween = (a: number, b: number): number =>
  (Math.atan2(Math.sin(a - b), Math.cos(a - b)) * 180) / Math.PI;

export const distance = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((v, axis) => v - b[axis]));

/**
 * Lets the worker answer the test runner, which gives up on it after a minute of silence. Tests
 * that film a whole game through a camera need it between plays on a slow machine.
 */
export const takeTurn = (): Promise<void> =>
  new Promise((resolve) => void globalThis.setImmediate(resolve));
