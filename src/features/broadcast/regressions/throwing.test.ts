import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, filmGame, jointsOf, label } from "./games.testHelper";

const STEP = 1 / 240;
/** The reference athlete all poses are drawn for, in metres. */
const TALL = 1.83;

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
}

const angle = (a: readonly number[], b: readonly number[]): number => {
  const dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  return (Math.acos(dot / Math.hypot(...a) / Math.hypot(...b)) * 180) / Math.PI;
};
const minus = (a: readonly number[], b: readonly number[]): number[] => a.map((v, i) => v - b[i]);

const measure = (
  script: PlayScript,
  track: ActorTrack,
  { motion, t0, t1 }: ActorTrack["segments"][number],
): Throw => {
  const release = t0 + (getMotionInfo(motion).markers.release ?? 0);
  const side = track.throws === "L" ? "l" : "r";
  const at = (t: number) => jointsOf(sampleActor(track, t).pose);
  const [before, now, after] = [at(release - STEP), at(release), at(t1 - 0.02)];
  const trunk = minus(now.neck_01, now.pelvis);
  const arm = minus(now[`lowerarm_${side}`], now[`upperarm_${side}`]);
  return {
    where: label(script, track.role, release),
    motion,
    side: track.throws,
    hand: distance(now[`hand_${side}`], before[`hand_${side}`]) / STEP,
    lean: (Math.atan2(trunk[2], trunk[1]) * 180) / Math.PI,
    raised: 180 - angle(trunk, arm),
    stride: distance(now[side === "l" ? "foot_r" : "foot_l"], at(t0)[`foot_${side}`]) / TALL,
    carried: after.pelvis[2] - now.pelvis[2],
  };
};

const throws: Throw[] = [];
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
