import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { REST_SKELETON } from "@blipit/scene3d/motion/skeleton";
import { jointPositions, solvePose } from "@blipit/scene3d/motion/solver";
import { multiply, rotate } from "@blipit/scene3d/motion/vec";
import { handPoint, sampleActor, sampleBall, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { degreesBetween, distance, filmGame, label } from "./games.testHelper";

const FRAME = 1 / 60;
const DEG = Math.PI / 180;

/** Metres between a held ball and the nearer hand. */
const adrift: { where: string; metres: number }[] = [];
/** Metres between a pitcher's hands a moment after the ball is out of the glove. */
const parting: { where: string; metres: number }[] = [];
/** Degrees between the catcher's forearm and mitt hand. */
const wrists: { where: string; bend: number }[] = [];
/** How far a head and shoulders turn from the hips, degrees. */
const NECK = 55;
/** Degrees the eyes of someone running to a grounder are off the plate, past what a neck allows. */
const eyes: { where: string; off: number }[] = [];

/** Metres between the joints of a throwing catcher's arm and those of the batter. */
const elbowRoom: { where: string; metres: number }[] = [];

const jointsAt = (track: ActorTrack, t: number): Record<string, Vec3> => {
  const { root, scale, pose } = sampleActor(track, t);
  const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
  return Object.fromEntries(
    Object.entries(joints).map(([bone, at]) => [bone, toWorld(root, scale, at)]),
  );
};

const throwPastBatter = (script: PlayScript): void => {
  const [catcher, batter] = (["C", "batter"] as const).map((role) =>
    script.actors.find((actor) => actor.role === role),
  );
  const segment = catcher?.segments.find(({ motion }) => motion === "catcher_throw");
  if (!catcher || !batter || !segment) return;
  const side = catcher.throws === "R" ? "r" : "l";
  let metres = Infinity;
  for (let t = segment.t0; t < segment.t0 + 1; t += FRAME) {
    const arm = jointsAt(catcher, t);
    for (const at of Object.values(jointsAt(batter, t)))
      for (const bone of [`hand_${side}`, `lowerarm_${side}`])
        metres = Math.min(metres, distance(arm[bone], at));
  }
  elbowRoom.push({ where: label(script, "C", segment.t0), metres });
};

const gripsOf = (track: ActorTrack, t: number) =>
  (["glove", "throwing"] as const).map((hand) => handPoint(track, t, hand));

const watchBall = (script: PlayScript): void =>
  script.ball.forEach((held, i) => {
    const next = script.ball[i + 1];
    if (held.kind !== "held" || held.hand !== "throwing" || next?.kind !== "flight") return;
    const track = script.actors.find(({ role }) => role === held.by)!;
    const where = label(script, held.by, held.t0);
    let metres = 0;
    for (let t = held.t0; t < next.t0; t += FRAME) {
      const ball = sampleBall(script, t)!;
      metres = Math.max(metres, Math.min(...gripsOf(track, t).map((at) => distance(at, ball))));
    }
    adrift.push({ where, metres });
    if (/^pitch_(windup|stretch)$/.test(motionAt(track, next.t0 - FRAME))) {
      const [glove, hand] = gripsOf(track, held.t0 + 0.2);
      parting.push({ where, metres: distance(glove, hand) });
    }
  });

const motionAt = ({ segments }: ActorTrack, t: number): string =>
  segments.find(({ t0, t1 }) => t0 <= t && t < t1)?.motion ?? "";

const mittBend = (track: ActorTrack, t: number): number => {
  const { pose } = sampleActor(track, t);
  const joints = jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
  const [elbow, wrist, dir] =
    track.throws === "R"
      ? [joints.lowerarm_l, joints.hand_l, pose.handDirL]
      : [joints.lowerarm_r, joints.hand_r, pose.handDirR];
  const forearm = wrist.map((v, i) => v - elbow[i]);
  const along = forearm.reduce((sum, v, i) => sum + v * dir[i], 0);
  return Math.acos(Math.min(1, along / Math.hypot(...forearm))) / DEG;
};

/** Heading of the face over the field, radians. */
const gaze = (track: ActorTrack, t: number): number => {
  const { root, pose } = sampleActor(track, t);
  const { rotations } = solvePose(pose, REST_SKELETON);
  const spine = ["spine_01", "spine_02", "spine_03", "neck_01", "head"] as const;
  const head = spine.reduce((q, bone) => multiply(q, rotations[bone]), rotations.pelvis);
  const [x, , z] = rotate(head, [0, 0, 1]);
  return root.yaw + Math.atan2(x, z);
};

const measure = (script: PlayScript, track: ActorTrack): void => {
  for (const { motion, t0, t1, watch } of track.segments) {
    if (motion === "catcher_receive")
      for (let t = t0; t < t1; t += FRAME)
        wrists.push({ where: label(script, track.role, t), bend: mittBend(track, t) });
    if (watch)
      for (let t = Math.max(t0 + 0.4, t1 - 0.5); t < t1; t += FRAME * 3) {
        const { at, yaw } = sampleActor(track, t).root;
        const home = Math.atan2(watch[0] - at[0], watch[1] - at[1]);
        const twisted = Math.max(0, Math.abs(degreesBetween(home, yaw)) - NECK);
        eyes.push({
          where: label(script, track.role, t),
          off: Math.abs(degreesBetween(home, gaze(track, t))) - twisted,
        });
      }
  }
};

beforeAll(async () => {
  for (const seed of [42, 88])
    for (const script of filmGame(seed)) {
      await takeTurn();
      watchBall(script);
      throwPastBatter(script);
      for (const track of script.actors) measure(script, track);
    }
}, 300_000);

it("sees enough throws, catches and grounders in two games", () => {
  expect(adrift.length).toBeGreaterThan(400);
  expect(parting.length).toBeGreaterThan(300);
  expect(wrists.length).toBeGreaterThan(5000);
  expect(eyes.length).toBeGreaterThan(100);
});

it("the ball passes from glove to hand while the two are together, never through the air", () => {
  expect(adrift.filter(({ metres }) => metres > 0.2)).toEqual([]);
});

it("the pitcher keeps the ball in the glove until the hands part", () => {
  expect(parting.filter(({ metres }) => metres < 0.12)).toEqual([]);
});

it("the catcher's wrist bends no farther than a wrist does", () => {
  expect(wrists.filter(({ bend }) => bend > 80)).toEqual([]);
});

it("the catcher throws past the batter, not through them", () => {
  expect(elbowRoom.length).toBeGreaterThan(10);
  expect(elbowRoom.filter(({ metres }) => metres < 0.3)).toEqual([]);
});

it("a fielder running to a grounder keeps their eyes toward the plate", () => {
  expect(eyes.filter(({ off }) => off > 33)).toEqual([]);
});
