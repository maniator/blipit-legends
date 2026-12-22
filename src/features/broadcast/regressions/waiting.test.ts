import type { BodyPose, MotionName } from "@blipit/scene3d/motion/types";
import { bodyAt, sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { distance, filmGame, isShown, jointsOf, label, segmentAt } from "./games.testHelper";

/** Seconds of standing in one place that are judged at a time. */
const WAIT = 4;
const EVERY = 0.5;

interface Wait {
  track: ActorTrack;
  from: number;
  name: string;
}

/** Stretches in which someone on screen stays on their spot. */
const waitsIn = (script: PlayScript): Wait[] =>
  script.actors.flatMap((track) => {
    const waits: Wait[] = [];
    for (let from = 0; from + WAIT < script.duration; from += WAIT) {
      if (!isShown(track, from) || !isShown(track, from + WAIT)) continue;
      const moved = distance(sampleRoot(track, from).at, sampleRoot(track, from + WAIT).at);
      const name = label(script, `${track.role} ${segmentAt(track, from).motion}`, from);
      if (moved < 0.05) waits.push({ track, from, name });
    }
    return waits;
  });

let waits: Wait[] = [];
beforeAll(() => {
  // Every fifth play still covers all innings, and keeps this quick.
  waits = filmGame(42)
    .filter((_, i) => i % 5 === 0)
    .flatMap(waitsIn);
  expect(waits.length).toBeGreaterThan(1000);
}, 300_000);

/** Reported: stiff between plays. Real people sway, look about and shift their weight. */
it("nobody freezes while they wait", () => {
  const travel = waits.map(({ track, from, name }) => {
    const start = jointsOf(sampleActor(track, from).pose);
    let most = 0;
    for (let t = from + EVERY; t <= from + WAIT; t += EVERY) {
      const now = jointsOf(sampleActor(track, t).pose);
      for (const joint of ["hand_l", "hand_r", "head"] as const)
        most = Math.max(most, distance(now[joint], start[joint]));
    }
    return { most, name };
  });
  // Somebody leaning at the rail may keep this still for a moment: as little as 9.8 mm in other
  // games.
  const frozen = travel.filter(({ most }) => most < 0.008);
  expect(frozen.slice(0, 10)).toEqual([]);
  const sorted = travel.map(({ most }) => most).sort((a, b) => a - b);
  expect(sorted[sorted.length >> 1]).toBeGreaterThan(0.1);
}, 300_000);

/** Standing with nothing to do. Stretches and poses with a bat or a stance do lift the arms. */
const IDLE: ReadonlySet<MotionName> = new Set(["stand"]);
/** Degrees both arms may stay away from the body at once. The reported pose held them at 15. */
const ARMS_OUT = 12;
/** What is seen may be a little more: broad hips and loose pants push the hands aside. */
const ARMS_SEEN_OUT = 15;

/** Reported: everyone is standing in a semi T pose. */
it("lets arms hang while someone just stands there", () => {
  const standing = waits.filter(
    ({ track, from }) =>
      IDLE.has(segmentAt(track, from).motion) && IDLE.has(segmentAt(track, from + WAIT).motion),
  );
  expect(standing.length).toBeGreaterThan(300);
  const nearest = (poseAt: (track: ActorTrack, t: number) => BodyPose) =>
    standing.map(({ track, from, name }) => {
      let out = Infinity;
      for (let t = from; t <= from + WAIT; t += EVERY)
        out = Math.min(out, armsOut(poseAt(track, t)));
      return { out, name };
    });
  expect(nearest(bodyAt).filter(({ out }) => out >= ARMS_OUT)).toEqual([]);
  const seen = nearest((track, t) => sampleActor(track, t).pose);
  expect(seen.filter(({ out }) => out >= ARMS_SEEN_OUT)).toEqual([]);
  // Broad players are the exception.
  expect(seen.filter(({ out }) => out >= ARMS_OUT).length).toBeLessThan(standing.length / 50);
}, 300_000);

/** Degrees from hanging straight down, sideways, of the arm that is closer to the body. */
const armsOut = (pose: BodyPose): number => {
  const joints = jointsOf(pose);
  const across = joints.upperarm_l.map((v, i) => v - joints.upperarm_r[i]);
  const width = Math.hypot(...across);
  const out = (side: "l" | "r"): number => {
    const arm = joints[`hand_${side}`].map((v, i) => v - joints[`upperarm_${side}`][i]);
    const sideways = arm.reduce((sum, v, i) => sum + (v * across[i]) / width, 0);
    return (
      (Math.atan2(side === "l" ? sideways : -sideways, Math.max(0.01, -arm[1])) * 180) / Math.PI
    );
  };
  return Math.min(out("l"), out("r"));
};
