import type { Vec3 } from "@feat/broadcast/field/geometry";

import {
  BALL_HEIGHT,
  boneLength,
  boneOffset,
  REST_HANDS,
  REST_SKELETON,
  type Side,
  SIDES,
} from "./skeleton";
import type { BodyPose, BoneName, Quat, SkeletonRest, SolvedPose, SolvePose } from "./types";
import {
  add,
  addScaled,
  alignFrame,
  axisAngle,
  clamp,
  conjugate,
  cross,
  DEG,
  dot,
  fraction,
  fromYawPitchRoll,
  IDENTITY,
  length,
  multiply,
  normalize,
  perpendicular,
  reject,
  rotate,
  scale,
  slerp,
  smooth,
  sub,
} from "./vec";

/** How the bend between pelvis and chest is shared by the spine, lowest bone first. */
const SPINE_SHARE = [0.3, 0.35, 0.35] as const;
const NECK_SHARE = 0.4;
/** Never lock a limb completely straight; people do not, and the bend plane would be lost. */
const MAX_EXTENSION = 0.998;

export interface TorsoFrame {
  pelvis: Quat;
  chest: Quat;
  /** World position of the chest bone and its rotation-carrying parents. */
  chestOrigin: Vec3;
  spine: readonly [Quat, Quat, Quat];
}

/** Forward kinematics from the pelvis to the chest. */
export const solveTorso = (
  pose: Pick<BodyPose, "pelvis" | "pelvisRot" | "chestRot">,
  rest: SkeletonRest,
): TorsoFrame => {
  const pelvis = fromYawPitchRoll(pose.pelvisRot);
  const bend = fromYawPitchRoll(pose.chestRot);
  const s1 = multiply(pelvis, fraction(bend, SPINE_SHARE[0]));
  const s2 = multiply(pelvis, fraction(bend, SPINE_SHARE[0] + SPINE_SHARE[1]));
  const chest = multiply(pelvis, bend);
  let at = add(pose.pelvis, rotate(pelvis, boneOffset(rest, "spine_01")));
  at = add(at, rotate(s1, boneOffset(rest, "spine_02")));
  at = add(at, rotate(s2, boneOffset(rest, "spine_03")));
  return { pelvis, chest, chestOrigin: at, spine: [s1, s2, chest] };
};

export const clavicleOrigin = (torso: TorsoFrame, rest: SkeletonRest, side: Side): Vec3 =>
  add(torso.chestOrigin, rotate(torso.chest, boneOffset(rest, `clavicle_${side}`)));

/**
 * Shoulder girdle: the collarbone rises with an overhead arm and slides forward with a
 * cross-body reach, which is what keeps raised arms from looking pinned on.
 */
export const solveClavicle = (
  torso: TorsoFrame,
  rest: SkeletonRest,
  side: Side,
  wrist: Vec3,
): Quat => {
  const out = side === "l" ? 1 : -1;
  const shoulder = add(
    clavicleOrigin(torso, rest, side),
    rotate(torso.chest, boneOffset(rest, `upperarm_${side}`)),
  );
  const local = rotate(conjugate(torso.chest), sub(wrist, shoulder));
  const reach =
    boneLength(rest, `upperarm_${side}`, `lowerarm_${side}`) +
    boneLength(rest, `lowerarm_${side}`, `hand_${side}`);
  const lift = clamp(local[1] / reach + 0.25, 0, 1.2) * 24 * DEG;
  const forward = clamp(local[2] / reach, -0.6, 1) * 16 * DEG;
  const inward = clamp((-local[0] * out) / reach, 0, 1) * 10 * DEG;
  const swing = multiply(
    axisAngle([0, 1, 0], -out * (forward + inward)),
    axisAngle([0, 0, 1], out * lift),
  );
  return multiply(torso.chest, swing);
};

/** Where a limb bends, given a preferred direction and a second opinion. */
export const bendDirection = (root: Vec3, goal: Vec3, pole: Vec3, spare: Vec3): Vec3 => {
  const dir = normalize(sub(goal, root), [0, -1, 0]);
  const main = reject(normalize(pole), dir);
  // A pole that lines up with the limb says nothing about its bend, and crossing that line would
  // flip the joint; the spare direction carries it around instead.
  const vague = 1 - smooth(length(main) / 0.7);
  return normalize(addScaled(main, reject(normalize(spare), dir), vague), perpendicular(dir));
};

/** Elbows and knees fold until flesh meets flesh, not until the bones overlap. */
const MAX_FOLD = 0.24;

/** Position of the middle joint of a two-bone limb whose end reaches for `goal`. */
export const solveJoint = (
  root: Vec3,
  goal: Vec3,
  pole: Vec3,
  upper: number,
  lower: number,
): { joint: Vec3; end: Vec3; bend: Vec3 } => {
  const line = sub(goal, root);
  const dir = normalize(line, [0, -1, 0]);
  const reach = clamp(length(line), (upper + lower) * MAX_FOLD, (upper + lower) * MAX_EXTENSION);
  const bend = normalize(reject(pole, dir), perpendicular(dir));
  const along = (upper * upper - lower * lower + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(0, upper * upper - along * along));
  return {
    joint: addScaled(addScaled(root, dir, along), bend, out),
    end: addScaled(root, dir, reach),
    bend,
  };
};

type LimbBones = readonly [root: BoneName, mid: BoneName, end: BoneName];

export const solveLimb = (
  rest: SkeletonRest,
  [a, b, c]: LimbBones,
  root: Vec3,
  goal: Vec3,
  pole: Vec3,
): { upper: Quat; lower: Quat; end: Vec3 } => {
  const ra = rest.bones[a].position;
  const rb = rest.bones[b].position;
  const rc = rest.bones[c].position;
  const restUpper = sub(rb, ra);
  const restLower = sub(rc, rb);
  // The bind pose bends every limb slightly, which defines its hinge.
  const restBend = reject(restUpper, normalize(sub(rc, ra)));
  const solved = solveJoint(root, goal, pole, length(restUpper), length(restLower));
  return {
    upper: alignFrame(restUpper, restBend, sub(solved.joint, root), solved.bend),
    lower: alignFrame(restLower, restBend, sub(solved.end, solved.joint), solved.bend),
    end: solved.end,
  };
};

const toeAngle = (ankle: Vec3, foot: Quat, pitch: number, rest: SkeletonRest, side: Side) => {
  if (pitch <= 0) return 0;
  const ball = add(ankle, rotate(foot, boneOffset(rest, `ball_${side}`)));
  const contact = 1 - smooth((ball[1] - BALL_HEIGHT) / 0.16);
  // On the ground the toes stay flat while the heel rises; in the air they relax.
  return -Math.min(pitch, 60 * DEG) * contact;
};

const solveLeg = (pose: BodyPose, pelvis: Quat, rest: SkeletonRest, side: Side) =>
  solveLimb(
    rest,
    [`thigh_${side}`, `calf_${side}`, `foot_${side}`],
    add(pose.pelvis, rotate(pelvis, boneOffset(rest, `thigh_${side}`))),
    side === "l" ? pose.footL : pose.footR,
    side === "l" ? pose.kneeL : pose.kneeR,
  );

/** Ankle bend of a foot that carries no weight, toes pointed away from the shin. */
const HANGING = axisAngle([1, 0, 0], 38 * DEG);

/** Which way a foot faces, and the heel lift its toes bend for. */
const turnFoot = (pose: BodyPose, side: Side, shin: Quat): { foot: Quat; pitch: number } => {
  const [yaw, pitch] = side === "l" ? pose.footRotL : pose.footRotR;
  const loose = pose.footLoose?.[side === "l" ? 0 : 1] ?? 0;
  const planted = fromYawPitchRoll([yaw, pitch, 0]);
  if (loose <= 0) return { foot: planted, pitch };
  return { foot: slerp(planted, multiply(shin, HANGING), loose), pitch: pitch * (1 - loose) };
};

/** Which way a foot of an unsolved pose faces. */
export const footTurn = (pose: BodyPose, side: Side, rest: SkeletonRest): Quat => {
  if (!pose.footLoose?.[side === "l" ? 0 : 1])
    return fromYawPitchRoll([...(side === "l" ? pose.footRotL : pose.footRotR), 0]);
  const pelvis = fromYawPitchRoll(pose.pelvisRot);
  return turnFoot(pose, side, solveLeg(pose, pelvis, rest, side).lower).foot;
};

export const solvePose: SolvePose = (pose, rest) => {
  const torso = solveTorso(pose, rest);
  const [s1, s2, chest] = torso.spine;
  const rotations = {} as Record<BoneName, Quat>;
  const local = (parent: Quat, world: Quat): Quat => multiply(conjugate(parent), world);

  rotations.pelvis = torso.pelvis;
  rotations.spine_01 = local(torso.pelvis, s1);
  rotations.spine_02 = local(s1, s2);
  rotations.spine_03 = local(s2, chest);
  const head = fromYawPitchRoll(pose.headRot);
  rotations.neck_01 = fraction(head, NECK_SHARE);
  rotations.head = fraction(head, 1 - NECK_SHARE);

  for (const side of SIDES) {
    const left = side === "l";
    const wrist = left ? pose.handL : pose.handR;
    const clavicle = solveClavicle(torso, rest, side, wrist);
    const shoulder = add(
      clavicleOrigin(torso, rest, side),
      rotate(clavicle, boneOffset(rest, `upperarm_${side}`)),
    );
    const arm = solveLimb(
      rest,
      [`upperarm_${side}`, `lowerarm_${side}`, `hand_${side}`],
      shoulder,
      wrist,
      left ? pose.elbowL : pose.elbowR,
    );
    const { direction, palm } = REST_HANDS[side];
    const hand = alignFrame(
      direction,
      palm,
      left ? pose.handDirL : pose.handDirR,
      left ? pose.palmL : pose.palmR,
    );
    rotations[`clavicle_${side}`] = local(chest, clavicle);
    rotations[`upperarm_${side}`] = local(clavicle, arm.upper);
    rotations[`lowerarm_${side}`] = local(arm.upper, arm.lower);
    rotations[`hand_${side}`] = local(arm.lower, hand);
    const curlAxis = normalize(cross(direction, palm));
    const grip = clamp(left ? pose.gripL : pose.gripR, 0, 1);
    rotations[`fingers_${side}`] = axisAngle(curlAxis, grip * 80 * DEG);
    rotations[`thumb_${side}`] = axisAngle(curlAxis, grip * 30 * DEG);

    const leg = solveLeg(pose, torso.pelvis, rest, side);
    const { foot, pitch } = turnFoot(pose, side, leg.lower);
    rotations[`thigh_${side}`] = local(torso.pelvis, leg.upper);
    rotations[`calf_${side}`] = local(leg.upper, leg.lower);
    rotations[`foot_${side}`] = local(leg.lower, foot);
    const toe = toeAngle(leg.end, foot, pitch, rest, side);
    rotations[`ball_${side}`] = toe === 0 ? IDENTITY : axisAngle([1, 0, 0], toe);
  }
  return { pelvisPosition: pose.pelvis, rotations, fingers: pose.fingers };
};

export type JointPositions = Record<BoneName, Vec3>;

/** World joint positions of a solved pose, in the actor's frame. */
export const jointPositions = (solved: SolvedPose, rest: SkeletonRest): JointPositions => {
  const positions = {} as JointPositions;
  const world = {} as Record<BoneName, Quat>;
  for (const bone of Object.keys(rest.bones) as BoneName[]) {
    const { parent } = rest.bones[bone];
    const own = solved.rotations[bone];
    if (!parent) {
      positions[bone] = solved.pelvisPosition;
      world[bone] = own;
      continue;
    }
    positions[bone] = add(positions[parent], rotate(world[parent], boneOffset(rest, bone)));
    world[bone] = multiply(world[parent], own);
  }
  return positions;
};

/** Signed bend helper for tests: how far a limb's middle joint sits toward its pole. */
export const bendToward = (root: Vec3, mid: Vec3, end: Vec3, pole: Vec3): number => {
  const dir = normalize(sub(end, root));
  return dot(reject(sub(mid, root), dir), normalize(reject(pole, dir), scale(pole, 1)));
};

/** The same for a pose of the usual body, in the actor's frame. */
export const jointsOf = (pose: BodyPose): JointPositions =>
  jointPositions(solvePose(pose, REST_SKELETON), REST_SKELETON);
