import type { Vec3 } from "@feat/broadcast/field/geometry";

import { ankleOver } from "./frame";
import { solePoint } from "./reach";
import { boneOffset, REST_SKELETON, type Side } from "./skeleton";
import { bendDirection } from "./solver";
import type { BodyPose } from "./types";
import {
  add,
  axisAngle,
  clamp,
  DEG,
  fromYawPitchRoll,
  lerp,
  mix,
  rotate,
  smooth,
  sub,
} from "./vec";

/**
 * Standing turns and changes of stance. Nobody can rotate on planted feet, so each foot is lifted,
 * carried round and put down in turn, while the hips follow and the head goes first.
 */
export interface Footwork {
  /** Pose at the start, in the actor's frame at the start. */
  before: BodyPose;
  /** Pose at the end, in the actor's frame at the end. */
  after: BodyPose;
  /** Whole turn of the actor's frame, radians; positive to the left. */
  turn: number;
  /** How far the frame has turned by now. */
  turned: number;
  /** Where the frame goes, x and z in the frame at the start; still when left out. */
  travel?: Ground;
  /** How far along that it is by now. */
  travelled?: Ground;
  /** 0…1 through the footwork. */
  progress: number;
}

type Ground = readonly [x: number, z: number];
const STILL: Ground = [0, 0];

/** Farthest one foot opens in a single step. */
const STEP_TURN = 95 * DEG;
const LIFT = 0.055;
/** Longest step that is still a step and not a stride. */
const STEP_LENGTH = 1.1;
/** Soles higher than this are in the air. */
const AIRBORNE = 0.012;
/** A foot closer to its new spot than this simply settles there. */
const NEAR = 0.05;
const ALIGNED = 9 * DEG;

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const spin = (v: Vec3, yaw: number): Vec3 => rotate(axisAngle([0, 1, 0], yaw), v);

const pairsFor = (turn: number): number => Math.max(1, Math.ceil(Math.abs(turn) / STEP_TURN));

/** Seconds an unhurried turn of this size takes. */
export const turnSeconds = (turn: number): number =>
  Math.abs(turn) < ALIGNED ? 0.25 : 0.2 + pairsFor(turn) * 0.24 + Math.abs(turn) * 0.12;

interface Placed {
  ball: Vec3;
  yaw: number;
  pitch: number;
}
const placedFoot = (pose: BodyPose, side: Side): Placed => {
  const [yaw, pitch] = side === "l" ? pose.footRotL : pose.footRotR;
  return { ball: solePoint(pose, side), yaw, pitch };
};

/** Does going from one pose to another need the feet to be lifted? */
export const needsSteps = (
  before: BodyPose,
  after: BodyPose,
  turn = 0,
  travel: Ground = STILL,
): boolean =>
  (["l", "r"] as const).some((side) => {
    const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
    const to = spin(b.ball, turn);
    return (
      Math.max(a.ball[1], b.ball[1]) > AIRBORNE ||
      Math.hypot(to[0] + travel[0] - a.ball[0], to[2] + travel[1] - a.ball[2]) > NEAR ||
      Math.abs(wrap(b.yaw + turn - a.yaw)) > ALIGNED
    );
  });

/** The farther either foot has to come round. Both share it, so they keep taking turns. */
const widestTurn = (before: BodyPose, after: BodyPose, turn: number): number =>
  Math.max(
    Math.abs(turn),
    ...(["l", "r"] as const).map((side) =>
      Math.abs(turn + wrap(placedFoot(after, side).yaw - placedFoot(before, side).yaw)),
    ),
  );

/** Seconds that getting from one pose to the other takes on foot. */
export const footworkSeconds = (before: BodyPose, after: BodyPose, turn = 0): number =>
  needsSteps(before, after, turn)
    ? Math.max(0.44, turnSeconds(widestTurn(before, after, turn)))
    : 0.25;

const farthestStep = ({ before, after, turn, travel = STILL }: Footwork): number =>
  Math.max(
    ...(["l", "r"] as const).map((side) => {
      const [a, b] = [placedFoot(before, side).ball, spin(placedFoot(after, side).ball, turn)];
      return Math.hypot(b[0] + travel[0] - a[0], b[2] + travel[1] - a[2]);
    }),
  );

/** Left-right pairs of steps, the same for both feet so they keep taking turns. */
const pairsOf = (work: Footwork): number =>
  Math.max(
    pairsFor(widestTurn(work.before, work.after, work.turn)),
    Math.ceil(farthestStep(work) / STEP_LENGTH),
  );

/** A foot already in the air lands first; one that ends in the air leaves last; else the inside. */
const leftGoesFirst = ({ before, after, turn }: Footwork): boolean => {
  const height = (pose: BodyPose) => solePoint(pose, "l")[1] - solePoint(pose, "r")[1];
  const [was, will] = [height(before), height(after)];
  if (Math.abs(was) > AIRBORNE) return was > 0;
  if (Math.abs(will) > AIRBORNE) return will < 0;
  return turn + wrap(after.pelvisRot[0] - before.pelvisRot[0]) >= 0;
};

/** Where a foot is in the starting frame, stepping from spot to spot. */
const stepping = (side: Side, work: Footwork, first: boolean): Placed => {
  const { before, after, turn, progress, travel = STILL } = work;
  const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
  const bend = wrap(b.yaw - a.yaw);
  const pairs = pairsOf(work);
  const spot = (k: number): Placed => ({
    ball: add(spin(mix(a.ball, b.ball, k), turn * k), [travel[0] * k, 0, travel[1] * k]),
    yaw: a.yaw + (bend + turn) * k,
    pitch: lerp(a.pitch, b.pitch, k),
  });
  // The first foot moves in the first half of every pair of steps, the other in the second.
  const local = clamp(progress, 0, 1) * pairs - (first ? 0 : 0.5);
  const done = clamp(Math.floor(local), 0, pairs);
  const swing = local < 0 || done >= pairs ? 0 : clamp((local - done) / 0.48, 0, 1);
  const [from, to] = [spot(done / pairs), spot(Math.min(1, (done + 1) / pairs))];
  if (swing <= 0) return from;
  if (swing >= 1) return to;
  // Up before it goes anywhere, and there before it comes down.
  const k = smooth((swing - 0.08) / 0.84);
  const far = Math.min(1, Math.hypot(...sub(to.ball, from.ball)) / 0.25 + Math.abs(to.yaw - from.yaw)); // prettier-ignore
  const air = Math.sin(Math.PI * swing);
  const ball = mix(from.ball, to.ball, k);
  return {
    ball: [ball[0], ball[1] + LIFT * (0.45 + 0.55 * far) * air ** 0.8, ball[2]],
    yaw: lerp(from.yaw, to.yaw, k),
    pitch: lerp(from.pitch, to.pitch, k) + 16 * DEG * Math.sin(Math.PI * Math.min(1, swing * 1.25)),
  };
};

const kneeOf = (pose: BodyPose, side: Side, foot: Placed): Vec3 => {
  const body = fromYawPitchRoll(pose.pelvisRot);
  const out = side === "l" ? 1 : -1;
  const outward = rotate(body, [out, 0, 0]);
  const hip = add(pose.pelvis, rotate(body, boneOffset(REST_SKELETON, `thigh_${side}`)));
  const aim = add(rotate(body, [out * 0.08, 0, 1]), [Math.sin(foot.yaw), 0, Math.cos(foot.yaw)]);
  return bendDirection(hip, ankleOver(foot), aim, outward);
};

/** Shoulders, arms and bat turned a little against the hips. */
const twistTrunk = (pose: BodyPose, yaw: number): BodyPose => {
  const about = (v: Vec3): Vec3 => add(pose.pelvis, spin(sub(v, pose.pelvis), yaw));
  const aim = (v: Vec3): Vec3 => spin(v, yaw);
  return {
    ...pose,
    chestRot: [pose.chestRot[0] + yaw, pose.chestRot[1], pose.chestRot[2]],
    handL: about(pose.handL),
    handR: about(pose.handR),
    handDirL: aim(pose.handDirL),
    handDirR: aim(pose.handDirR),
    palmL: aim(pose.palmL),
    palmR: aim(pose.palmR),
    elbowL: aim(pose.elbowL),
    elbowR: aim(pose.elbowR),
    batDir: pose.batDir && aim(pose.batDir),
  };
};

/**
 * Replaces the feet of `pose`, given in the actor's frame as it stands now, with feet that step
 * from where they were to where they are going.
 */
export const applyFootwork = (pose: BodyPose, work: Footwork): BodyPose => {
  const { turn, turned, progress, travelled = STILL } = work;
  if (progress <= 0 && turned === 0) return { ...pose, ...feetOf(work.before) };
  if (progress >= 1) return pose;
  const leftFirst = leftGoesFirst(work);
  const p = clamp(progress, 0, 1);
  // Eyes first, then hips, then shoulders.
  const trunk = clamp(turn * (smooth(p - 0.1) - smooth(p)), -18 * DEG, 18 * DEG);
  const gaze = clamp(turn * (smooth(p + 0.28) - smooth(p)), -40 * DEG, 40 * DEG);
  const body = twistTrunk(pose, trunk);
  const place = (side: Side): Placed => {
    const world = stepping(side, work, (side === "l") === leftFirst);
    const ball = spin(sub(world.ball, [travelled[0], 0, travelled[1]]), -turned);
    return { ...world, ball, yaw: world.yaw - turned };
  };
  const [left, right] = [place("l"), place("r")];
  // Weight goes over the foot that stays, with a little give in the knees.
  const pairs = pairsOf(work);
  const cycle = Math.sin(2 * Math.PI * p * pairs) * Math.sin(Math.PI * p);
  const shift = spin([(leftFirst ? -1 : 1) * 0.03 * cycle, 0, 0], body.pelvisRot[0]);
  const pelvis = add(body.pelvis, [shift[0], -0.022 * Math.sin(Math.PI * p), shift[2]]);
  const settled = { ...body, pelvis };
  return {
    ...settled,
    headRot: [
      clamp(pose.headRot[0] + gaze - trunk, -75 * DEG, 75 * DEG),
      pose.headRot[1],
      pose.headRot[2],
    ],
    footL: ankleOver(left),
    footR: ankleOver(right),
    footRotL: [left.yaw, left.pitch],
    footRotR: [right.yaw, right.pitch],
    kneeL: kneeOf(settled, "l", left),
    kneeR: kneeOf(settled, "r", right),
  };
};

const feetOf = ({ footL, footR, footRotL, footRotR, kneeL, kneeR }: BodyPose) => ({
  footL,
  footR,
  footRotL,
  footRotR,
  kneeL,
  kneeR,
});
