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
  /** 0…1 through the footwork. */
  progress: number;
}

/** Farthest one foot opens in a single step. */
const STEP_TURN = 95 * DEG;
const LIFT = 0.055;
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
export const needsSteps = (before: BodyPose, after: BodyPose, turn = 0): boolean =>
  (["l", "r"] as const).some((side) => {
    const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
    const to = spin(b.ball, turn);
    return (
      Math.hypot(to[0] - a.ball[0], to[2] - a.ball[2]) > NEAR ||
      Math.abs(wrap(b.yaw + turn - a.yaw)) > ALIGNED
    );
  });

/** Where a foot is in the starting frame, stepping from spot to spot. */
const stepping = (
  side: Side,
  { before, after, turn, progress }: Footwork,
  first: boolean,
): Placed => {
  const [a, b] = [placedFoot(before, side), placedFoot(after, side)];
  const bend = wrap(b.yaw - a.yaw);
  const pairs = pairsFor(Math.abs(turn) > Math.abs(bend) ? turn : bend);
  const spot = (k: number): Placed => ({
    ball: spin(mix(a.ball, b.ball, k), turn * k),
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
  const k = smooth(swing);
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
  const { turn, turned, progress } = work;
  if (progress <= 0 && turned === 0) return { ...pose, ...feetOf(work.before) };
  if (progress >= 1) return pose;
  const whole = turn + wrap(work.after.pelvisRot[0] - work.before.pelvisRot[0]);
  const leftFirst = whole >= 0;
  const p = clamp(progress, 0, 1);
  // Eyes first, then hips, then shoulders.
  const trunk = clamp(turn * (smooth(p - 0.1) - smooth(p)), -18 * DEG, 18 * DEG);
  const gaze = clamp(turn * (smooth(p + 0.28) - smooth(p)), -40 * DEG, 40 * DEG);
  const body = twistTrunk(pose, trunk);
  const place = (side: Side): Placed => {
    const world = stepping(side, work, (side === "l") === leftFirst);
    return { ...world, ball: spin(world.ball, -turned), yaw: world.yaw - turned };
  };
  const [left, right] = [place("l"), place("r")];
  // Weight goes over the foot that stays, with a little give in the knees.
  const pairs = pairsFor(whole);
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
