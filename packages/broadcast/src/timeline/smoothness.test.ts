import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { sampleMotion } from "@blipit/scene3d/motion";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { REST_SKELETON } from "@blipit/scene3d/motion/skeleton";
import { solveTorso } from "@blipit/scene3d/motion/solver";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { ActorDraft } from "./actorDraft";
import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const FRAME = 1 / 60;
const DEG = Math.PI / 180;
const RUNS = new Set<MotionName>(["jog", "run", "field_catch_run"]);
/** These bring the body into a run themselves, in the middle of a stride. */
const UNDER_WAY = new Set<MotionName>([
  ...RUNS,
  "bat_drop_run",
  "bat_bunt_run",
  "runner_break",
  "runner_tag_break",
]);
const SIDES = ["l", "r"] as const;

const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const size = (a: Vec3): number => Math.hypot(...a);

const runner = (yaw = 0): ActorDraft =>
  new ActorDraft(
    {
      role: "SS",
      team: 0,
      playerId: null,
      side: "R",
      at: [0, -30],
      yaw,
      equipment: { glove: "field", head: "cap" },
      idle: "stand",
    },
    { height: 1, heavy: 0, lean: 0, power: 0 },
  );

/** How far the chest is out to the left of the hips, metres. */
const leaning = (track: ActorTrack, t: number): number => {
  const { pose } = sampleActor(track, t);
  return solveTorso(pose, REST_SKELETON).chestOrigin[0] - pose.pelvis[0];
};

describe("a steady run", () => {
  it.each([3, 4, 5, 6.5, 8])("carries the hips without a jolt at %d m/s", (speed) => {
    let last: number | null = null;
    let falling: number | null = null;
    for (let t = 1; t < 2.5; t += FRAME) {
      const { pelvis } = sampleMotion(speed < 5 ? "jog" : "run", t, {
        side: "R",
        speed,
        travelled: speed * t,
      });
      const now: number | null = last === null ? null : (pelvis[1] - last) / FRAME;
      // The hips used to drop two metres a second faster from one frame to the next.
      if (now !== null && falling !== null) expect(Math.abs(now - falling)).toBeLessThan(1.2);
      falling = now;
      last = pelvis[1];
    }
  });
});

describe("leaning", () => {
  it("goes into a turn", () => {
    for (const side of [1, -1]) {
      const draft = runner(Math.PI);
      draft.go({
        t0: 0,
        t1: 6,
        via: [
          [0, -48],
          [18 * side, -48],
        ],
      });
      let most = 0;
      for (let t = 1; t < 5; t += 0.05) {
        const out = leaning(draft.track, t);
        if (Math.abs(out) > Math.abs(most)) most = out;
      }
      // Facing the outfield, positive x is on the right.
      expect(most * -side).toBeGreaterThan(0.03);
    }
  });

  it("has nothing to do with which way someone faces", () => {
    const [straight, turning] = [runner(), runner()];
    for (const draft of [straight, turning])
      draft.go({ t0: 0, t1: 4, via: [[0, -12]], carry: true });
    turning.track.path = turning.track.path.map((key) => ({ ...key, yaw: key.t * 1.5 }));
    for (let t = 1; t < 3; t += 0.05)
      expect(Math.abs(leaning(turning.track, t) - leaning(straight.track, t))).toBeLessThan(0.001);
  });
});

it("someone who has to turn round goes one way round, not back and forth", () => {
  for (const off of [-3.1, -2.4, 2.4, 3.1]) {
    const draft = runner(Math.PI + off);
    // Round the back of a bend, so that the way ahead itself turns past half a circle.
    draft.go({
      t0: 0,
      t1: 3.2,
      via: [
        [0, -42],
        [9 * Math.sign(off), -44],
      ],
    });
    const { path } = draft.track;
    const steps = path.slice(1).map((key, i) => (key.yaw ?? 0) - (path[i].yaw ?? 0));
    for (const step of steps) expect(Math.abs(step)).toBeLessThan(2);
    const back = steps.filter((step) => step * Math.sign(steps.find((s) => Math.abs(s) > 0.05)!) < -0.35); // prettier-ignore
    expect(back).toEqual([]);
  }
});

/** What a viewer sees of someone, in the world: hips, which way they face, hands and soles. */
const outline = (track: ActorTrack, t: number): Vec3[] => {
  const { pose, root, scale } = sampleActor(track, t);
  const facing = root.yaw + pose.pelvisRot[0];
  // Thirty centimetres from the middle, two centimetres are four degrees.
  const hips: Vec3 = [pose.pelvis[0], pose.pelvis[1], pose.pelvis[2]];
  const middle = toWorld(root, scale, hips);
  return [
    middle,
    [middle[0] + 0.3 * Math.sin(facing), middle[1], middle[2] + 0.3 * Math.cos(facing)],
    ...[pose.handL, pose.handR, solePoint(pose, "l"), solePoint(pose, "r")].map((p) =>
      toWorld(root, scale, p),
    ),
  ];
};
const apart = (a: Vec3[], b: Vec3[]): number => Math.max(...a.map((p, i) => size(minus(p, b[i]))));

/** Moments at which part of a body is in two places at once, more than three centimetres apart. */
const jumpsOf = (track: ActorTrack, until: number): string[] => {
  const jumps: string[] = [];
  const end = Math.min(until, track.visible[1]);
  let [t0, was] = [track.visible[0], outline(track, track.visible[0])];
  for (let t1 = t0 + FRAME; t1 < end; t1 += FRAME) {
    const now = outline(track, t1);
    let [lo, a, hi, b] = [t0, was, t1, now];
    // Halve the frame, always keeping the half with more movement in it.
    while (hi - lo > 1e-4 && apart(a, b) > 0.03) {
      const mid = (lo + hi) / 2;
      const m = outline(track, mid);
      if (apart(a, m) > apart(m, b)) [hi, b] = [mid, m];
      else [lo, a] = [mid, m];
    }
    if (hi - lo <= 1e-4 && apart(a, b) > 0.03) {
      const { motion } = track.segments.filter((s) => s.t0 <= hi).pop()!;
      const parts = a.map((p, i) => (size(minus(p, b[i])) * 100).toFixed(0)).join(" ");
      jumps.push(`${track.role} ${motion} at ${hi.toFixed(3)}, cm: ${parts}`);
    }
    [t0, was] = [t1, now];
  }
  return jumps;
};

it.each([
  [5, "fast", 42, 66],
  [5, "brisk", 2, 19],
  [7, "realistic", 70, 80],
] as const)(
  "nobody is in two places at once, game %i, %s",
  async (seed, pacing, first, last) => {
    const jumps: string[] = [];
    let stage: Stage | null = null;
    for (const event of playGame(seed).events.slice(first, last)) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing });
      stage = stageAfter(script);
      for (const track of script.actors)
        jumps.push(...jumpsOf(track, script.duration).map((jump) => `#${event.seq} ${jump}`));
    }
    // One step of a few centimetres in a whole stretch of plays goes unseen.
    expect(jumps.length, jumps.join("\n")).toBeLessThan(2);
  },
  300_000,
);

interface Trouble {
  frames: number;
  jolts: number;
  heels: string[];
  starts: number;
  slips: string[];
}

/** Everyone in a few plays, frame by frame. */
const watch = (track: ActorTrack, until: number, seen: Trouble): void => {
  let before: { hips: Vec3; pitch: readonly number[] } | null = null;
  let speed: Vec3 | null = null;
  for (let t = track.visible[0]; t < Math.min(until, track.visible[1]); t += FRAME) {
    const { pose, root, scale } = sampleActor(track, t);
    const now = {
      hips: toWorld(root, scale, pose.pelvis),
      pitch: [pose.footRotL[1], pose.footRotR[1]],
    };
    seen.frames += 1;
    if (before) {
      const step = minus(now.hips, before.hips);
      const next: Vec3 = [step[0] / FRAME, step[1] / FRAME, step[2] / FRAME];
      if (speed && size(minus(next, speed)) > 0.8) seen.jolts += 1;
      speed = next;
      const { pitch } = before;
      const heel = Math.max(...now.pitch.map((p, i) => Math.abs(p - pitch[i]))) / DEG;
      if (heel > 45) seen.heels.push(`${track.role} ${heel.toFixed(0)}° at ${t.toFixed(2)}`);
    }
    before = now;
  }
  track.segments.slice(1).forEach(({ motion, t0 }, i) => {
    const still = Math.max(...[-0.1, -1e-3].map((d) => sampleRoot(track, t0 + d).speed)) < 0.1;
    const outside = t0 < track.visible[0] + 0.1 || t0 > Math.min(until, track.visible[1]) - 0.1;
    if (!RUNS.has(motion) || UNDER_WAY.has(track.segments[i].motion) || !still || outside) return;
    seen.starts += 1;
    const [stood, gone] = [t0 - 1e-3, t0 + 0.05].map((at) => {
      const { pose, root, scale } = sampleActor(track, at);
      return SIDES.map((side) => toWorld(root, scale, solePoint(pose, side)));
    });
    // At least the foot that pushes off is still where it was.
    const moved = Math.min(...SIDES.map((_, n) => size(minus(gone[n], stood[n]))));
    if (moved > 0.05) seen.slips.push(`${track.role} ${moved.toFixed(2)} m at ${t0.toFixed(2)}`);
  });
};

it("nobody jerks, snaps a heel or starts a run with both feet off their place", async () => {
  const seen: Trouble = { frames: 0, jolts: 0, heels: [], starts: 0, slips: [] };
  let stage: Stage | null = null;
  // Two hits, a walk's worth of pitches and a change of sides.
  for (const event of playGame(42).events.slice(0, 14)) {
    await takeTurn();
    const script = buildPlayScript(event, { stage, pacing: "realistic" });
    stage = stageAfter(script);
    for (const track of script.actors)
      if (!/ump|coach|bench/.test(track.role)) watch(track, script.duration, seen);
  }
  expect(seen.starts).toBeGreaterThan(20);
  expect(seen.slips).toEqual([]);
  expect(seen.heels).toEqual([]);
  // Two in a hundred when runs still began in the middle of a stride.
  expect(seen.jolts / seen.frames).toBeLessThan(0.005);
}, 300_000);
