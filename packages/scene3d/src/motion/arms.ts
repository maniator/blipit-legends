import type { Vec3 } from "../field/geometry";
import { ARM_REACH, boneLength, REST_SKELETON, type Side } from "./skeleton";
import {
  add,
  addScaled,
  axisAngle,
  clamp,
  cross,
  DEG,
  normalize,
  perpendicular,
  reject,
  rotate,
  scale,
  sub,
} from "./vec";

/**
 * Arms are authored relative to the shoulder, in the chest's axes, so they ride along with the
 * trunk. Wrist orientation is authored as forearm rotation and wrist flexion rather than as free
 * directions, which keeps every hand anatomically possible.
 */
export interface ArmGoal {
  /** Wrist relative to the shoulder joint, chest axes, metres. */
  at: Vec3;
  /** Direction the elbow points, chest axes. */
  elbow: Vec3;
  /** Forearm rotation in degrees: 0 handshake, +80 palm down, -80 palm up. */
  turn: number;
  /** Wrist flexion toward the palm, degrees. */
  flex: number;
}

export const UPPER_ARM = boneLength(REST_SKELETON, "upperarm_l", "lowerarm_l");
export const FOREARM = boneLength(REST_SKELETON, "lowerarm_l", "hand_l");

const outward = (side: Side): number => (side === "l" ? 1 : -1);

export const defaultElbow = (side: Side): Vec3 => [outward(side) * 0.45, -0.8, -0.45];

/** Hand placed by position. `x` is measured outward from the body for either arm. */
export const hand = (
  side: Side,
  [out, up, forward]: Vec3,
  options: { elbow?: Vec3; turn?: number; flex?: number } = {},
): ArmGoal => {
  const s = outward(side);
  const { elbow = [0.45, -0.8, -0.45], turn = 0, flex = 5 } = options;
  return { at: [out * s, up, forward], elbow: [elbow[0] * s, elbow[1], elbow[2]], turn, flex };
};

export interface JointAngles {
  /** Upper arm elevation: 0 hanging, 90 level with the shoulder. */
  raise: number;
  /** Upper arm heading when level: 0 straight out to the side, + forward. */
  forward: number;
  /** External rotation: 0 forearm forward, 90 up, 180 laid back. */
  external: number;
  /** Elbow bend: 0 straight. */
  bend: number;
  turn?: number;
  flex?: number;
}

/** Hand placed by joint angles, as throwing mechanics are measured. */
export const joints = (side: Side, a: JointAngles): ArmGoal => {
  const s = outward(side);
  const raise = (a.raise - 90) * DEG;
  const heading = a.forward * DEG;
  const level: Vec3 = [s * Math.cos(heading), 0, Math.sin(heading)];
  const upper = add(scale(level, Math.cos(raise)), [0, Math.sin(raise), 0]);
  const front: Vec3 = [-s * Math.sin(heading), 0, Math.cos(heading)];
  const above = add(scale(level, -Math.sin(raise)), [0, Math.cos(raise), 0]);
  const swing = add(
    scale(front, Math.cos(a.external * DEG)),
    scale(above, Math.sin(a.external * DEG)),
  );
  const bend = a.bend * DEG;
  const forearm = add(scale(upper, Math.cos(bend)), scale(swing, Math.sin(bend)));
  return {
    at: add(scale(upper, UPPER_ARM), scale(forearm, FOREARM)),
    elbow: scale(swing, -1),
    turn: a.turn ?? 0,
    flex: a.flex ?? 0,
  };
};

/** Degrees behind straight down from which an upper arm is held back, and the way it still has. */
const BEHIND = { from: 15, way: 38 };
/** Share of what the upper arm is held back by that the forearm follows; the elbow opens for the rest. */
const FOLLOWS = 0.65;

/**
 * Keeps the elbow of somebody running behind the ribs. An upper arm that swings back slows down
 * before it gets anywhere near level with the shoulder. `lean` is how far the trunk is bent
 * forward, in degrees; `low` is how much of that is a runner staying low, who may reach higher.
 */
export const elbowDown = (goal: ArmGoal, lean: number, low = 0): ArmGoal => {
  const { at, elbow } = goal;
  const reach = clamp(Math.hypot(...at), 0.08, ARM_REACH * 0.997);
  const ahead = normalize(at);
  const along = (UPPER_ARM ** 2 - FOREARM ** 2 + reach ** 2) / (2 * reach);
  const off = Math.sqrt(Math.max(0, UPPER_ARM ** 2 - along ** 2));
  const joint = addScaled(scale(ahead, along), normalize(reject(elbow, ahead)), off);
  const behind = Math.atan2(-joint[2], -joint[1]) / DEG + lean - BEHIND.from;
  if (behind <= 0) return goal;
  const way = BEHIND.way + 0.7 * low;
  const back = behind - way * (1 - Math.exp(-behind / way));
  const turned = (v: Vec3, degrees: number): Vec3 =>
    rotate(axisAngle([1, 0, 0], -degrees * DEG), v);
  const upper = turned(joint, back);
  const wrist = add(upper, turned(sub(scale(ahead, reach), joint), back * FOLLOWS));
  return { ...goal, at: wrist, elbow: normalize(reject(upper, normalize(wrist))) };
};

/** Direction, reach, elbow, turn and flex as one interpolable row (arcs, not chords). */
export const packArm = ({ at, elbow, turn, flex }: ArmGoal): number[] => {
  const reach = Math.hypot(...at);
  const dir = normalize(at);
  return [...dir, reach, ...normalize(elbow), turn, flex];
};
export const unpackArm = (v: readonly number[]): ArmGoal => ({
  at: scale(normalize([v[0], v[1], v[2]]), clamp(v[3], 0.08, ARM_REACH * 0.997)),
  elbow: [v[4], v[5], v[6]],
  turn: v[7],
  flex: v[8],
});

/** Hand direction and palm normal that follow from the forearm and the authored wrist. */
export const orientHand = (
  side: Side,
  shoulder: Vec3,
  elbow: Vec3,
  wrist: Vec3,
  turn: number,
  flex: number,
): { dir: Vec3; palm: Vec3 } => {
  const forearm = normalize(sub(wrist, elbow));
  const s = outward(side);
  // With a neutral forearm the thumb lies on the side the elbow bends toward.
  const neutral = normalize(reject(sub(shoulder, elbow), forearm), perpendicular(forearm));
  const thumb = rotate(axisAngle(forearm, s * clamp(turn, -95, 95) * DEG), neutral);
  const palm = scale(cross(forearm, thumb), s);
  const f = clamp(flex, -75, 80) * DEG;
  return {
    dir: normalize(addScaled(scale(forearm, Math.cos(f)), palm, Math.sin(f))),
    palm: normalize(addScaled(scale(palm, Math.cos(f)), forearm, -Math.sin(f))),
  };
};
