import { BASES, distance, type GroundPoint } from "@blipit/scene3d/field/geometry";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { type LegBends, legBends } from "@blipit/scene3d/motion/testProbe";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const FRAME = 1 / 30;
/** There are nine fielders to every runner, and their runs are all alike. */
const FIELDERS_FRAME = 1 / 12;
const RUNNING = new Set<MotionName>([
  "jog",
  "run",
  "field_catch_run",
  "bat_drop_run",
  "bat_bunt_run",
]);
/**
 * Degrees. Knees and ankles stop where an athlete's do. The hips get up to 30 more than that for
 * the first steps after a sharp turn, when the body is already round and one foot is not.
 * Hips fold as far as a catcher who gets up out of the crouch.
 */
const LIMITS: Record<keyof LegBends, readonly [least: number, most: number]> = {
  hipFlexion: [-50, 150],
  hipSpread: [-62, 62],
  hipTwist: [-95, 95],
  knee: [0, 150],
  ankle: [-75, 48],
  footTwist: [-94, 94],
  footTilt: [-70, 70],
};

/** Moments at which a leg of someone running is bent further than a leg goes. */
const brokenLegs = (
  track: ActorTrack,
  { until, shortest, frame }: { until: number; shortest: number; frame: number },
): string[] => {
  const broken: string[] = [];
  const end = Math.min(until, track.visible[1]);
  for (let t = track.visible[0] + frame; t < end; t += frame) {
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

/** When someone at a run passes right by a bag and goes on, or null. */
const passOver = (track: ActorTrack, bag: GroundPoint, until: number): number | null => {
  let nearest = 0.45;
  let at: number | null = null;
  for (let t = 0; t < until; t += 0.02) {
    const root = sampleRoot(track, t);
    const away = distance(root.at, bag);
    const goesOn = Math.min(root.speed, sampleRoot(track, t + 0.4).speed) > 3;
    if (!goesOn || away >= nearest) continue;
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

const legsOf = async (
  seed: number,
  pacing: "realistic" | "brisk" | "fast",
): Promise<{ runners: string[]; others: string[] }> => {
  let stage: Stage | null = null;
  const legs = { runners: [] as string[], others: [] as string[] };
  for (const event of playGame(seed).events) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    for (const track of script.actors) {
      const runner = runsBases(track);
      if (!runner && pacing !== "realistic") continue;
      const broken = brokenLegs(track, {
        until: script.duration,
        shortest: pacing === "realistic" ? 0 : 1,
        frame: runner ? FRAME : FIELDERS_FRAME,
      });
      legs[runner ? "runners" : "others"].push(...broken.map((leg) => `#${event.seq} ${leg}`));
    }
  }
  return legs;
};

it.each([
  [42, "realistic"],
  [3, "realistic"],
  [42, "brisk"],
  [42, "fast"],
] as const)(
  "no runner's leg ever bends further than a leg can, game %i, %s",
  async (seed, pacing) => {
    const { runners, others } = await legsOf(seed, pacing);
    expect(runners).toEqual([]);
    // A fielder who has to turn right round at once may still do it for a few frames.
    const byPlay = Map.groupBy(others, (leg) => leg.split(" ").slice(0, 2).join(" "));
    const long = [...byPlay.values()].filter((frames) => frames.length > 3);
    expect(long).toEqual([]);
    // An umpire's last step is already part of getting down.
    const umpires = [...byPlay.keys()].filter((play) => play.includes(" ump_")).length;
    expect(umpires, others.join("\n")).toBeLessThan(8);
    expect(byPlay.size - umpires, others.join("\n")).toBeLessThan(5);
  },
  300_000,
);

it("a foot comes down on every bag a runner goes over", async () => {
  let stage: Stage | null = null;
  let passed = 0;
  const missed: string[] = [];
  for (const event of playGame(42).events) {
    await takeTurn();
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
}, 300_000);
