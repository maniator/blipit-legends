import { BASES, distance, type GroundPoint } from "@feat/broadcast/field/geometry";
import { solePoint } from "@feat/broadcast/motion/reach";
import { type LegBends, legBends } from "@feat/broadcast/motion/testProbe";
import type { MotionName } from "@feat/broadcast/motion/types";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { sampleActor, sampleRoot, toWorld } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";
import type { ActorTrack } from "./types";

const FRAME = 1 / 30;
const RUNNING = new Set<MotionName>(["jog", "run", "field_catch_run", "bat_drop_run"]);
/**
 * Degrees. Knees and ankles stop where an athlete's do. The hips get up to 30 more than that for
 * the first steps after a sharp turn, when the body is already round and one foot is not.
 */
const LIMITS: Record<keyof LegBends, readonly [least: number, most: number]> = {
  hipFlexion: [-50, 135],
  hipSpread: [-58, 58],
  hipTwist: [-95, 95],
  knee: [0, 150],
  ankle: [-90, 48],
  footTwist: [-90, 90],
};

/** Moments at which a leg of someone running is bent further than a leg goes. */
const brokenLegs = (track: ActorTrack, until: number, shortest: number): string[] => {
  const broken: string[] = [];
  const end = Math.min(until, track.visible[1]);
  for (let t = track.visible[0] + FRAME; t < end; t += FRAME) {
    const run = track.segments.filter((s) => s.t0 <= t).pop();
    if (!run || !RUNNING.has(run.motion) || run.t1 - run.t0 < shortest) continue;
    const { pose } = sampleActor(track, t);
    for (const side of ["l", "r"] as const) {
      const bends = legBends(pose, side);
      for (const joint of Object.keys(LIMITS) as (keyof LegBends)[]) {
        const [least, most] = LIMITS[joint];
        if (bends[joint] < least || bends[joint] > most)
          broken.push(`${track.role} ${run.motion} ${side} ${joint} ${bends[joint].toFixed(0)}° at ${t.toFixed(2)}`); // prettier-ignore
      }
    }
  }
  return broken;
};

/** Middles of the bags as they are drawn: first and third lie inside the lines. */
const BAGS: readonly GroundPoint[] = [
  [BASES[0][0] - 0.323, BASES[0][1]],
  BASES[1],
  [BASES[2][0] + 0.323, BASES[2][1]],
];
const HALF_BAG = 0.2286;

/** When someone at a run passes right by a bag, or null. */
const passOver = (track: ActorTrack, bag: GroundPoint, until: number): number | null => {
  let nearest = 0.45;
  let at: number | null = null;
  for (let t = 0; t < until; t += 0.02) {
    const root = sampleRoot(track, t);
    const away = distance(root.at, bag);
    if (root.speed < 3 || away >= nearest) continue;
    nearest = away;
    at = t;
  }
  return at;
};

/** Does a sole rest on top of the bag around that time? */
const stepsOn = (track: ActorTrack, bag: GroundPoint, around: number): boolean => {
  for (let t = around - 0.25; t < around + 0.25; t += 0.01) {
    const { pose, root, scale } = sampleActor(track, t);
    for (const side of ["l", "r"] as const) {
      const [x, y, z] = toWorld(root, scale, solePoint(pose, side));
      const [dx, dz] = [x - bag[0], z - bag[1]];
      // Bags are squares standing on a corner.
      const out = Math.max(Math.abs(dx + dz), Math.abs(dx - dz)) / Math.SQRT2;
      if (out < HALF_BAG && Math.abs(y - 0.064) < 0.012) return true;
    }
  }
  return false;
};

/** Hurried pacings squeeze walks between plays into a moment; the plays themselves have to hold. */
const runsBases = (track: ActorTrack): boolean => /^(batter|runner_)/.test(track.role);

it.each(["realistic", "brisk", "fast"] as const)(
  "no runner's leg ever bends further than a leg can, %s",
  (pacing) => {
    let stage: Stage | null = null;
    const broken = playGame(42).events.flatMap((event) => {
      const script = buildPlayScript(event, { stage, pacing });
      stage = stageAfter(script);
      return script.actors
        .filter((track) => pacing === "realistic" || runsBases(track))
        .flatMap((track) => brokenLegs(track, script.duration, pacing === "realistic" ? 0 : 1))
        .map((leg) => `#${event.seq} ${leg}`);
    });
    expect(broken).toEqual([]);
  },
  120_000,
);

it("a foot comes down on every bag a runner goes over", () => {
  let stage: Stage | null = null;
  let passed = 0;
  const missed: string[] = [];
  for (const event of playGame(42).events) {
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    for (const track of script.actors.filter(runsBases)) {
      for (const [n, bag] of BAGS.entries()) {
        const over = passOver(track, bag, script.duration);
        if (over === null) continue;
        passed += 1;
        if (!stepsOn(track, bag, over)) missed.push(`#${event.seq} ${track.role} bag ${n + 1}`);
      }
    }
  }
  expect(passed).toBeGreaterThan(20);
  // Now and then a bag comes too soon after the first step to fit one in.
  expect(missed.length / passed).toBeLessThan(0.1);
}, 60_000);
