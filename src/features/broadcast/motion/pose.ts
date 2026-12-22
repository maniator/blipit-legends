import type { Vec3 } from "@feat/broadcast/field/geometry";

import type { BodyPose, Fingers } from "./types";
import {
  clamp,
  fromYawPitchRoll,
  lerp,
  mix,
  normalize,
  reject,
  slerp,
  toYawPitchRoll,
} from "./vec";

export const mirrorVec = (v: Vec3): Vec3 => [-v[0], v[1], v[2]];
const mirrorTurn = (r: Vec3): Vec3 => [-r[0], r[1], -r[2]];

/** Reflect left and right. Bats, gloves and gait all follow. */
export const mirrorPose = (p: BodyPose): BodyPose => ({
  pelvis: mirrorVec(p.pelvis),
  pelvisRot: mirrorTurn(p.pelvisRot),
  chestRot: mirrorTurn(p.chestRot),
  headRot: mirrorTurn(p.headRot),
  handL: mirrorVec(p.handR),
  handR: mirrorVec(p.handL),
  handDirL: mirrorVec(p.handDirR),
  handDirR: mirrorVec(p.handDirL),
  palmL: mirrorVec(p.palmR),
  palmR: mirrorVec(p.palmL),
  elbowL: mirrorVec(p.elbowR),
  elbowR: mirrorVec(p.elbowL),
  kneeL: mirrorVec(p.kneeR),
  kneeR: mirrorVec(p.kneeL),
  footL: mirrorVec(p.footR),
  footR: mirrorVec(p.footL),
  footRotL: [-p.footRotR[0], p.footRotR[1]],
  footRotR: [-p.footRotL[0], p.footRotL[1]],
  footLoose: p.footLoose && [p.footLoose[1], p.footLoose[0]],
  fingers: p.fingers && [p.fingers[1], p.fingers[0]],
  gripL: p.gripR,
  gripR: p.gripL,
  batDir: p.batDir && mirrorVec(p.batDir),
});

const turnBetween = (a: Vec3, b: Vec3, w: number): Vec3 =>
  toYawPitchRoll(slerp(fromYawPitchRoll(a), fromYawPitchRoll(b), w));
const aim = (a: Vec3, b: Vec3, w: number): Vec3 => normalize(mix(a, b, w), a);
const angle = (a: number, b: number, w: number): number =>
  a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * w;

/** How loosely the feet hang between two poses. */
export const mixLoose = (a: BodyPose, b: BodyPose, w: number): BodyPose["footLoose"] => {
  if (!a.footLoose && !b.footLoose) return undefined;
  const [[al, ar], [bl, br]] = [a.footLoose ?? [0, 0], b.footLoose ?? [0, 0]];
  return [lerp(al, bl, w), lerp(ar, br, w)];
};

const CLOSED: Fingers = [0, 0, 0, 0];
/** Fingers held out between two poses. */
export const mixFingers = (a: BodyPose, b: BodyPose, w: number): BodyPose["fingers"] => {
  if (!a.fingers && !b.fingers) return undefined;
  const [from, to] = [a.fingers ?? [CLOSED, CLOSED], b.fingers ?? [CLOSED, CLOSED]];
  const hand = (side: 0 | 1): Fingers =>
    from[side].map((v, i) => lerp(v, to[side][i], w)) as unknown as Fingers;
  return [hand(0), hand(1)];
};

/** Crossfade between two poses that are expressed in the same frame. */
export const blendPoses = (a: BodyPose, b: BodyPose, weight: number): BodyPose => {
  const w = clamp(weight, 0, 1);
  if (w === 0) return a;
  if (w === 1) return b;
  const hand = (dirA: Vec3, palmA: Vec3, dirB: Vec3, palmB: Vec3): [Vec3, Vec3] => {
    const dir = aim(dirA, dirB, w);
    return [dir, normalize(reject(mix(palmA, palmB, w), dir), palmA)];
  };
  const [handDirL, palmL] = hand(a.handDirL, a.palmL, b.handDirL, b.palmL);
  const [handDirR, palmR] = hand(a.handDirR, a.palmR, b.handDirR, b.palmR);
  return {
    pelvis: mix(a.pelvis, b.pelvis, w),
    pelvisRot: turnBetween(a.pelvisRot, b.pelvisRot, w),
    chestRot: turnBetween(a.chestRot, b.chestRot, w),
    headRot: turnBetween(a.headRot, b.headRot, w),
    handL: mix(a.handL, b.handL, w),
    handR: mix(a.handR, b.handR, w),
    handDirL,
    handDirR,
    palmL,
    palmR,
    elbowL: aim(a.elbowL, b.elbowL, w),
    elbowR: aim(a.elbowR, b.elbowR, w),
    kneeL: aim(a.kneeL, b.kneeL, w),
    kneeR: aim(a.kneeR, b.kneeR, w),
    footL: mix(a.footL, b.footL, w),
    footR: mix(a.footR, b.footR, w),
    footRotL: [angle(a.footRotL[0], b.footRotL[0], w), lerp(a.footRotL[1], b.footRotL[1], w)],
    footRotR: [angle(a.footRotR[0], b.footRotR[0], w), lerp(a.footRotR[1], b.footRotR[1], w)],
    footLoose: mixLoose(a, b, w),
    fingers: mixFingers(a, b, w),
    gripL: lerp(a.gripL, b.gripL, w),
    gripR: lerp(a.gripR, b.gripR, w),
    batDir: a.batDir && b.batDir ? aim(a.batDir, b.batDir, w) : w < 0.5 ? a.batDir : b.batDir,
  };
};
