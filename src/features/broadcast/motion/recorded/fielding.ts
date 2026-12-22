import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, hand, joints, packArm, unpackArm } from "../arms";
import type { ArmKey } from "../clip";
import { buildTrack, type Keys, sampleTrack, type Track } from "../tracks";
import type { Quat } from "../types";
import {
  axisAngle,
  conjugate,
  DEG,
  fromYawPitchRoll,
  lerp,
  multiply,
  smooth,
  toYawPitchRoll,
} from "../vec";
import fielding from "./fielding.json";
import { armOf, LEFT_ARM, RIGHT_ARM, unpack } from "./people";

/**
 * Real people pitching, throwing and reaching for the ground: motion capture from Carnegie Mellon
 * University, baked by `scripts/broadcast/motion/recorded/fielding.py`, which documents the rows.
 */
export type TakeName = keyof typeof fielding;

/** One moment of a body, in the units clips are authored in. */
export interface Moment {
  pelvis: readonly number[];
  hips: readonly number[];
  chest: readonly number[];
  armL: ArmGoal;
  armR: ArmGoal;
  footL: readonly number[];
  footR: readonly number[];
}

const WIDTH = 37;
const FEET = 27;
const takes = new Map<TakeName, Track>();
const trackOf = (name: TakeName): Track => {
  let track = takes.get(name);
  if (!track) {
    const rows = unpack(fielding[name].rows, WIDTH);
    const { seconds } = fielding[name];
    track = buildTrack(rows.map((row, i) => [(seconds * i) / (rows.length - 1), ...row]));
    takes.set(name, track);
  }
  return track;
};

const scaled = (row: readonly number[], from: number, by: number): number[] =>
  row.slice(from, from + 3).map((v) => v / by);
const footOf = (row: readonly number[], from: number): number[] => [
  row[from] / 1000,
  Math.max(0, row[from + 1]) / 1000,
  row[from + 2] / 1000,
  row[from + 3],
  row[from + 4],
];

/** The recorded person at a second of the take. */
export const recordedMoment = (name: TakeName, at: number): Moment => {
  const row = sampleTrack(trackOf(name), at);
  return {
    pelvis: scaled(row, 0, 1000),
    hips: scaled(row, 3, 10),
    chest: scaled(row, 6, 10),
    armL: armOf(row, LEFT_ARM),
    armR: armOf(row, RIGHT_ARM),
    footL: footOf(row, FEET),
    footR: footOf(row, FEET + 5),
  };
};

export const recordedEvents = <N extends TakeName>(name: N): (typeof fielding)[N]["events"] =>
  fielding[name].events;

const mixed = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => lerp(v, b[i] ?? 0, k));
export const mixArm = (a: ArmGoal, b: ArmGoal, k: number): ArmGoal =>
  k <= 0 ? a : k >= 1 ? b : unpackArm(mixed(packArm(a), packArm(b), k));

/** Part of the way from one moment to another. */
export const mixMoment = (
  a: Moment,
  b: Moment,
  { body = 0, armL = body, armR = body, footL = 0, footR = 0 }: Partial<Record<string, number>>,
): Moment => ({
  pelvis: mixed(a.pelvis, b.pelvis, body),
  hips: mixed(a.hips, b.hips, body),
  chest: mixed(a.chest, b.chest, body),
  armL: mixArm(a.armL, b.armL, armL),
  armR: mixArm(a.armR, b.armR, armR),
  footL: mixed(a.footL, b.footL, footL),
  footR: mixed(a.footR, b.footR, footR),
});

/** 0 before `from`, 1 after `to`, eased in between. */
export const rise = (t: number, from: number, to: number): number =>
  smooth((t - from) / (to - from));

/** The share of a sideways lean that comes from the hips. */
const OVER_HIPS = 0.4;

/** Hips and chest, in degrees, tipped sideways as seen from home plate. */
export const tipped = (
  { hips, chest }: Pick<Moment, "hips" | "chest">,
  degrees: number,
): Pick<Moment, "hips" | "chest"> => {
  const turn = (angles: readonly number[]): Quat =>
    fromYawPitchRoll(angles.map((v) => v * DEG) as unknown as Vec3);
  const angles = (q: Quat, near: readonly number[]): number[] =>
    toYawPitchRoll(q).map((v, i) => {
      const found = v / DEG;
      return found - 360 * Math.round((found - near[i]) / 360);
    });
  const roll = (k: number): Quat => axisAngle([0, 0, 1], -degrees * k * DEG);
  const [below, above] = [turn(hips), turn(chest)];
  const newHips = multiply(roll(OVER_HIPS), below);
  const newChest = multiply(conjugate(newHips), multiply(roll(1), multiply(below, above)));
  return { hips: angles(newHips, hips), chest: angles(newChest, chest) };
};

/** The elbow leads to the target at the height of the shoulder, the glove hanging a little lower. */
const POINTED = hand("l", [0.42, -0.14, 0.22], { elbow: [0.6, 0.6, -0.4], turn: 60, flex: 10 });
/** Then the elbow is pulled in beside the ribs and the chest comes to the glove. */
const TUCKED = hand("l", [0.02, 0.02, 0.28], { elbow: [0.6, -0.6, -0.55], turn: -20, flex: 15 });

/**
 * The glove arm of a hard throw. The recorded men are amateurs: they swing the glove up past the face
 * and let it drop to the knee before the ball is gone. Professionals point it and tuck it.
 */
export const gloveArm = (
  recorded: ArmGoal,
  t: number,
  { opens, plant, release }: Record<"opens" | "plant" | "release", number>,
): ArmGoal => {
  const pointed = mixArm(recorded, POINTED, rise(t, opens, (opens + plant) / 2));
  return mixArm(pointed, TUCKED, rise(t, plant - 0.04, release + 0.02));
};

export interface PlayedKeys {
  pelvis: Keys;
  hips: Keys;
  chest: Keys;
  armL: readonly ArmKey[];
  armR: readonly ArmKey[];
  footL: Keys;
  footR: Keys;
}

const KEYS_PER_SECOND = 60;

interface Played {
  take: TakeName;
  /** Pairs of clip second and take second. Between them time runs smoothly, never backward. */
  pace: Keys;
  /** Clip seconds to fill with keys. */
  from: number;
  to: number;
  /** Changes a moment before it is keyed: joins to other poses, a shorter stride. */
  shape?: (moment: Moment, t: number) => Moment;
}

/** A take as a clip's channels, at the clip's own pace. */
export const playTake = ({ take, pace, from, to, shape }: Played): PlayedKeys => {
  const clock = buildTrack(pace);
  const count = Math.ceil((to - from) * KEYS_PER_SECOND);
  const moments = Array.from({ length: count + 1 }, (_, i) => {
    const t = from + ((to - from) * i) / count;
    const moment = recordedMoment(take, sampleTrack(clock, t)[0]);
    return { t, moment: shape ? shape(moment, t) : moment };
  });
  const keys = (name: Exclude<keyof Moment, "armL" | "armR">): Keys =>
    moments.map(({ t, moment }) => [t, ...moment[name]]);
  return {
    pelvis: keys("pelvis"),
    hips: keys("hips"),
    chest: keys("chest"),
    footL: keys("footL"),
    footR: keys("footR"),
    armL: moments.map(({ t, moment }) => [t, moment.armL]),
    armR: moments.map(({ t, moment }) => [t, moment.armR]),
  };
};

/** What the recording has no markers for: how the wrist lays back, snaps and turns over. */
const WRIST: Keys = [
  [-0.3, 40, 5],
  [-0.12, 25, -15],
  [-0.045, 5, -32],
  [-0.016, 2, -16],
  [0, 8, 8],
  [0.03, 45, 38],
  [0.1, 70, 36],
  [0.24, 60, 16],
  [0.5, 25, 8],
];
const wrist = buildTrack(WRIST);
/**
 * Just before the ball leaves, a professional's forearm lies back until it is almost level: 170 to
 * 180 degrees of external rotation (Fleisig et al. 1999). The recorded men get about halfway.
 */
const laidBack = joints("r", { raise: 94, forward: 2, external: 172, bend: 88 });
const LAY_BACK = 0.6;
/**
 * As it leaves, a professional's upper arm is square to the trunk and the elbow almost straight
 * (abduction 93 degrees, flexion 23, Fleisig et al. 1999). The recorded men drop the elbow by 25,
 * so this overshoots a little to bring the mix there.
 */
const letGo = joints("r", { raise: 118, forward: 40, external: 50, bend: 20 });
const LET_GO = 0.9;
/** The throwing hand of a recorded throw, `since` seconds after the ball leaves it. `effort` 1 is flat out. */
export const throwingWrist = (arm: ArmGoal, since: number, effort = 1): ArmGoal => {
  const [turn, flex] = sampleTrack(wrist, since);
  const w = rise(since, -0.45, -0.3) * (1 - rise(since, 0.35, 0.6));
  const back = effort * LAY_BACK * rise(since, -0.12, -0.03) * (1 - rise(since, -0.03, 0.025));
  const high = effort * LET_GO * rise(since, -0.12, 0.01) * (1 - rise(since, 0.02, 0.16));
  return {
    ...mixArm(mixArm(arm, letGo, high), laidBack, back),
    turn: lerp(arm.turn, turn, w),
    flex: lerp(arm.flex, flex, w),
  };
};
