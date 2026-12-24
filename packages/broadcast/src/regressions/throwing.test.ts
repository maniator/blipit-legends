import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleBall, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { degreesBetween, distance, filmGame, jointsOf, label } from "./games.testHelper";

const STEP = 1 / 240;
/** The reference athlete all poses are drawn for, in metres. */
const TALL = 1.83;

type Segment = ActorTrack["segments"][number];

interface Throw {
  where: string;
  motion: MotionName;
  side: "L" | "R";
  /** Metres a second of the throwing hand as it lets go. */
  hand: number;
  /** Degrees the trunk leans toward the target as the ball leaves. */
  lean: number;
  /** Degrees between the upper arm and the line of the trunk. */
  raised: number;
  /** From where the back foot began to where the front one is, as a share of body height. */
  stride: number;
  /** Metres the hips travel on after the ball has left. */
  carried: number;
  /** Degrees the trunk leans toward the glove side as the ball leaves. */
  over: number;
  /** Where the glove is as the ball leaves, from the hips (0) to the shoulders (1). */
  tucked: number;
  /** The most the trunk leans toward the target after the ball has left, degrees. */
  bow: number;
}

/** What only a pitcher does, in metres. */
interface Delivery {
  where: string;
  /** The ball above the field, home plate's level, as it leaves the hand. */
  height: number;
  /** The glove above the chin while the front knee is up. */
  high: number;
  /** The front foot above the ground halfway from the top of the kick to where it lands. */
  step: number;
  /** From one hand to the other at the top of the kick. */
  apart: number;
  /** How high the back foot flies up after the throw, and how fast it comes down, metres a second. */
  kicked: number;
  drop: number;
}

const angle = (a: readonly number[], b: readonly number[]): number => {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  return (Math.acos(dot / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
};
const minus = (a: readonly number[], b: readonly number[]): number[] => a.map((v, i) => v - b[i]);

const measure = (script: PlayScript, track: ActorTrack, { motion, t0, t1 }: Segment): Throw => {
  const release = t0 + (getMotionInfo(motion).markers.release ?? 0);
  const side = track.throws === "L" ? "l" : "r";
  const at = (t: number) => jointsOf(sampleActor(track, t).pose);
  const [before, now, after] = [at(release - STEP), at(release), at(t1 - 0.02)];
  const trunk = minus(now.neck_01, now.pelvis);
  const leanAt = (t: number): number => {
    const joints = at(t);
    const [, y, z] = minus(joints.neck_01, joints.pelvis);
    return (Math.atan2(z, y) * 180) / Math.PI;
  };
  const glove = side === "l" ? "r" : "l";
  const arm = minus(now[`lowerarm_${side}`], now[`upperarm_${side}`]);
  return {
    where: label(script, track.role, release),
    motion,
    side: track.throws,
    hand: distance(now[`hand_${side}`], before[`hand_${side}`]) / STEP,
    lean: leanAt(release),
    raised: 180 - angle(trunk, arm),
    stride: distance(now[side === "l" ? "foot_r" : "foot_l"], at(t0)[`foot_${side}`]) / TALL,
    carried: after.pelvis[2] - now.pelvis[2],
    // The glove side is to the left, +x, of somebody who throws right.
    over: ((Math.atan2(trunk[0], trunk[1]) * 180) / Math.PI) * (side === "r" ? 1 : -1),
    tucked: (now[`hand_${glove}`][1] - now.pelvis[1]) / trunk[1],
    bow: Math.max(...[0.1, 0.15, 0.2, 0.25, 0.3].map((later) => leanAt(release + later))),
  };
};

const deliver = (script: PlayScript, track: ActorTrack, { motion, t0 }: Segment): Delivery => {
  const { release = 0, plant = 0 } = getMotionInfo(motion).markers;
  const [glove, front] = track.throws === "L" ? ["hand_r", "foot_r"] : ["hand_l", "foot_l"];
  const at = (t: number) => jointsOf(sampleActor(track, t0 + t).pose) as Record<string, Vec3>;
  const top = plant - 0.5;
  // The bullpen throws balls of its own, whatever the game's ball does at that moment.
  const thrown =
    !track.role.startsWith("pen_") &&
    script.ball.some(
      ({ kind, t0: from }) => kind === "flight" && Math.abs(from - t0 - release) < 0.01,
    );
  const ball = thrown ? sampleBall(script, t0 + release + 0.001) : null;
  const lifted = Array.from({ length: 20 }, (_, i) => at(top - 0.2 + i * 0.03));
  const back = Array.from({ length: 50 }, (_, i) => {
    return at(release + i * 0.015)[front === "foot_l" ? "foot_r" : "foot_l"][1];
  });
  return {
    where: label(script, track.role, t0 + release),
    height: ball ? ball[1] : NaN,
    high: Math.max(...lifted.map((joints) => joints[glove][1] - joints.head[1])),
    step: at((top + plant) / 2)[front][1],
    apart: distance(at(top).hand_l, at(top).hand_r),
    kicked: Math.max(...back),
    drop: Math.max(...back.slice(1).map((y, i) => (back[i] - y) / 0.015)),
  };
};

/** First basemen as they start to stretch. */
const stretches: { where: string; waited: number; turned: number; safe: boolean }[] = [];
/** Taggers with the glove down: from the free hand to the middle of the chest, in metres. */
const tags: { where: string; free: number }[] = [];
const faceThrow = (script: PlayScript, track: ActorTrack, { t0 }: Segment): void => {
  const waiting = track.segments.find(
    (segment) => segment.motion === "field_target" && Math.abs(segment.t1 - t0) < 0.02,
  );
  const [before, during] = [t0 - 0.05, t0 + 0.5].map((t) => sampleActor(track, t).root.yaw);
  stretches.push({
    where: label(script, track.role, t0),
    waited: waiting ? t0 - waiting.t0 : 0,
    turned: Math.abs(degreesBetween(before, during)),
    safe: script.event.kind === "pitch" && !script.event.moves.some(({ to }) => to === "out"),
  });
};

const throws: Throw[] = [];
const deliveries: Delivery[] = [];
const crouches: { where: string; hips: number; knees: number; apart: number; glove: number }[] = [];

beforeAll(async () => {
  for (const seed of [3, 42])
    for (const script of filmGame(seed)) {
      await takeTurn();
      for (const track of script.actors)
        for (const segment of track.segments) {
          const { motion, t0, t1 } = segment;
          const { release } = getMotionInfo(motion).markers;
          const whole = t1 - t0 > getMotionInfo(motion).duration - 0.05;
          if (release !== undefined && whole && /^(pitch|field|catcher)_/.test(motion))
            throws.push(measure(script, track, segment));
          if (/^pitch_(windup|stretch)$/.test(motion) && whole)
            deliveries.push(deliver(script, track, segment));
          if (motion === "field_stretch_first") faceThrow(script, track, segment);
          if (motion === "field_tag") {
            const down = t0 + (getMotionInfo(motion).markers.touch ?? 0);
            const joints = jointsOf(sampleActor(track, down).pose);
            const free = joints[track.throws === "L" ? "hand_l" : "hand_r"];
            tags.push({
              where: label(script, track.role, down),
              free: distance(free, joints.spine_03),
            });
          }
          if (motion === "catcher_crouch" && t1 - t0 > 1.8 && sampleRoot(track, t1).speed === 0) {
            const pose = jointsOf(sampleActor(track, t1 - 0.1).pose);
            const glove = pose[track.throws === "L" ? "hand_r" : "hand_l"];
            crouches.push({
              where: label(script, track.role, t1 - 0.1),
              hips: pose.pelvis[1],
              knees: Math.min(pose.calf_l[1], pose.calf_r[1]),
              apart: Math.abs(pose.calf_l[0] - pose.calf_r[0]),
              glove: glove[2] - pose.pelvis[2],
            });
          }
        }
    }
}, 300_000);

const those = (motions: RegExp, wrong: (t: Throw) => boolean): Throw[] =>
  throws.filter((t) => motions.test(t.motion) && wrong(t));
const outside = (v: number, low: number, high: number): boolean => v < low || v > high;

/** Fleisig et al. 1999 and later studies of professionals, with room for the amateurs recorded. */
it.each(["L", "R"])("%s pitchers stride, lean and raise the elbow like professionals", (side) => {
  const pitches = throws.filter(
    (t) => /^pitch_(windup|stretch)$/.test(t.motion) && t.side === side,
  );
  expect(pitches.length).toBeGreaterThan(50);
  expect(pitches.filter((t) => outside(t.stride, 0.68, 0.9))).toEqual([]);
  expect(pitches.filter((t) => outside(t.lean, 20, 45))).toEqual([]);
  expect(pitches.filter((t) => outside(t.raised, 75, 105))).toEqual([]);
  expect(pitches.filter((t) => outside(t.hand, 16, 26))).toEqual([]);
});

it("pitchers let the ball go as high up as major leaguers do", () => {
  // 1.76 to 1.83 m on average (Statcast), give or take 15 cm from man to man.
  const seen = deliveries.filter(({ height }) => !Number.isNaN(height));
  expect(seen.length).toBeGreaterThan(200);
  expect(seen.filter(({ height }) => outside(height, 1.6, 2.05))).toEqual([]);
  const mean = seen.reduce((sum, { height }) => sum + height, 0) / seen.length;
  expect(outside(mean, 1.72, 1.9)).toBe(false);
});

it("hard throws lean to the glove side, over a tucked glove, and go on down after the ball", () => {
  const hard = /^(pitch_windup|pitch_stretch|field_throw)$/;
  expect(those(hard, ({ over }) => outside(over, 10, 40))).toEqual([]);
  expect(those(hard, ({ tucked }) => outside(tucked, 0.2, 1))).toEqual([]);
  expect(those(/^pitch_(windup|stretch)$/, ({ bow }) => bow < 50)).toEqual([]);
  expect(those(/^field_throw$/, ({ bow }) => bow < 40)).toEqual([]);
});

it("the ball stays in the glove until the knee comes down, and the back foot flies up after", () => {
  expect(deliveries.filter(({ apart }) => apart > 0.3)).toEqual([]);
  expect(deliveries.filter(({ kicked }) => outside(kicked, 0.5, 1.1))).toEqual([]);
  // It swings down. It is not stamped.
  expect(deliveries.filter(({ drop }) => drop > 6)).toEqual([]);
});

it("the free hand stays by the body on a tag", () => {
  expect(tags.length).toBeGreaterThan(5);
  expect(tags.filter(({ free }) => free > 0.5)).toEqual([]);
});

it("a pitcher's glove stays below the face and the front foot goes down before it goes out", () => {
  expect(deliveries.filter(({ high }) => high > 0)).toEqual([]);
  expect(deliveries.filter(({ step }) => step > 0.4)).toEqual([]);
});

it("the first baseman has turned to the thrower before stretching, safe or out", () => {
  expect(stretches.filter(({ turned }) => turned > 12)).toEqual([]);
  for (const result of [true, false]) {
    const those = stretches.filter(({ safe }) => safe === result);
    expect(those.length).toBeGreaterThan(result ? 2 : 20);
    // Now and then the ball gets there as soon as they do.
    expect(those.filter(({ waited }) => waited > 0.15).length).toBe(those.length);
  }
});

it("the throw carries the pitcher on down the mound", () => {
  expect(those(/^pitch_(windup|stretch)$/, (t) => outside(t.carried, 0.4, 0.9))).toEqual([]);
});

it("hard throws come over the top with a whole arm, tosses do not", () => {
  const hard = /^(field_throw|field_pivot|catcher_throw)$/;
  expect(those(hard, () => true).length).toBeGreaterThan(100);
  expect(those(hard, (t) => outside(t.hand, 15, 26) || t.raised < 70)).toEqual([]);
  expect(those(/^field_toss$/, (t) => outside(t.hand, 4, 10))).toEqual([]);
});

it("the catcher sits wide with level thighs and the mitt out in front", () => {
  expect(crouches.length).toBeGreaterThan(200);
  expect(crouches.filter(({ hips, knees }) => hips > knees - 0.03)).toEqual([]);
  expect(crouches.filter(({ apart }) => apart < 0.6)).toEqual([]);
  expect(crouches.filter(({ glove }) => glove < 0.4)).toEqual([]);
});
