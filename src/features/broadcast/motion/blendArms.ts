import type { Vec3 } from "@feat/broadcast/field/geometry";

import { FOREARM, UPPER_ARM } from "./arms";
import { restingShoulder, shoulderOf } from "./frame";
import { REST_SKELETON, type Side } from "./skeleton";
import { bendDirection, solveJoint, solveTorso, type TorsoFrame } from "./solver";
import type { BodyPose, Quat } from "./types";
import {
  add,
  addScaled,
  alignFrame,
  conjugate,
  dot,
  length,
  lerp,
  multiply,
  normalize,
  rotate,
  scale,
  slerp,
  sub,
} from "./vec";

/**
 * Arms on their way from one movement to another. Mixing where the hands are in space would draw
 * them along a straight line, which leads through the chest whenever they change sides, and would
 * turn hands without the forearms they grow from. So arms swing from the shoulder, along with the
 * trunk, and every hand keeps to its own forearm.
 */

/** Half the width and depth of a chest with a shirt on it, and its reach up and down, metres. */
const TRUNK = { wide: 0.17, deep: 0.135, low: -0.2, high: 0.3 } as const;

interface Arm {
  /** Wrist from the shoulder, in the chest's axes. */
  at: Vec3;
  elbow: Vec3;
  /** The hand as seen from its forearm. */
  hand: Quat;
}

const AHEAD: Vec3 = [0, 0, 1];
const UP: Vec3 = [0, 1, 0];

const wristOf = (pose: BodyPose, side: Side): Vec3 => (side === "l" ? pose.handL : pose.handR);

/** Forearm and elbow for a wrist, the way the solver will have them. */
const forearmOf = (
  torso: TorsoFrame,
  { side, wrist, pole }: { side: Side; wrist: Vec3; pole: Vec3 },
) => {
  const shoulder = shoulderOf(torso, side, wrist);
  const { joint, bend } = solveJoint(shoulder, wrist, pole, UPPER_ARM, FOREARM);
  return { joint, turned: alignFrame(AHEAD, UP, normalize(sub(wrist, joint)), bend) };
};

const armOf = (pose: BodyPose, torso: TorsoFrame, side: Side): Arm => {
  const wrist = wristOf(pose, side);
  const [pole, dir, palm] =
    side === "l"
      ? [pose.elbowL, pose.handDirL, pose.palmL]
      : [pose.elbowR, pose.handDirR, pose.palmR];
  const toChest = conjugate(torso.chest);
  const { turned } = forearmOf(torso, { side, wrist, pole });
  return {
    at: rotate(toChest, sub(wrist, restingShoulder(torso, side))),
    elbow: rotate(toChest, normalize(pole)),
    hand: multiply(conjugate(turned), alignFrame(AHEAD, UP, dir, palm)),
  };
};

/** From one direction to another, round by way of `detour` the more they are opposed. */
const swingBy = ({ a, b, detour }: { a: Vec3; b: Vec3; detour: Vec3 }, k: number): Vec3 => {
  const opposed = (1 - dot(a, b)) / 2;
  const straight: Vec3 = [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  return normalize(addScaled(straight, detour, 2 * k * (1 - k) * opposed * opposed * 2), detour);
};

/** Metres and way a forearm has to move to come out of the trunk, in the chest's axes. */
const outOfTrunk = (elbow: Vec3, wrist: Vec3): Vec3 => {
  let push: Vec3 = [0, 0, 0];
  // From below the elbow to the knuckles.
  for (let along = 0.3; along <= 1.3; along += 0.2) {
    const [x, y, z] = addScaled(elbow, sub(wrist, elbow), along);
    if (y < TRUNK.low || y > TRUNK.high) continue;
    const depth = 1 - Math.hypot(x / TRUNK.wide, z / TRUNK.deep);
    if (depth <= 0) continue;
    // Forward, unless the arm is already clearly beside or behind the body.
    const ahead = z / TRUNK.deep + 0.5;
    const [nx, , nz] = normalize(
      [x / TRUNK.wide, 0, ahead < 0 ? Math.min(-0.25, ahead) : Math.max(0.25, ahead)],
      AHEAD,
    );
    const out = depth * (Math.abs(nx) * TRUNK.wide + Math.abs(nz) * TRUNK.deep);
    if (out > length(push)) push = [nx * out, 0, nz * out];
  }
  return push;
};

/** `k` of the way from the arms of `a` to those of `b`, on the trunk that `body` has. */
export const blendArms = (
  { a, b, body }: { a: BodyPose; b: BodyPose; body: BodyPose },
  k: number,
): BodyPose => {
  const [from, to, torso] = [a, b, body].map((pose) => solveTorso(pose, REST_SKELETON));
  const toChest = conjugate(torso.chest);
  const out = { ...body };
  for (const side of ["l", "r"] as const) {
    const [was, will] = [armOf(a, from, side), armOf(b, to, side)];
    const outward = side === "l" ? 1 : -1;
    const way = swingBy(
      { a: normalize(was.at), b: normalize(will.at), detour: [outward * 0.35, 0, 0.94] },
      k,
    );
    const natural: Vec3 = [outward * 0.4, -0.8, -0.4];
    const elbow = rotate(torso.chest, swingBy({ a: was.elbow, b: will.elbow, detour: natural }, k));
    let at = scale(way, lerp(length(was.at), length(will.at), k));
    const settle = () => {
      const wrist = add(restingShoulder(torso, side), rotate(torso.chest, at));
      const pole = bendDirection(
        shoulderOf(torso, side, wrist),
        wrist,
        elbow,
        rotate(torso.chest, natural),
      );
      return { wrist, pole, ...forearmOf(torso, { side, wrist, pole }) };
    };
    let arm = settle();
    for (let n = 0; n < 3; n += 1) {
      const push = outOfTrunk(
        rotate(toChest, sub(arm.joint, torso.chestOrigin)),
        rotate(toChest, sub(arm.wrist, torso.chestOrigin)),
      );
      if (length(push) < 0.004) break;
      // Both ends are as their movements have them, inside or not, so nothing may jump there.
      at = addScaled(at, push, Math.min(1, 8 * k * (1 - k)));
      arm = settle();
    }
    const hand = multiply(arm.turned, slerp(was.hand, will.hand, k));
    const [dir, palm] = [rotate(hand, AHEAD), rotate(hand, UP)];
    if (side === "l")
      Object.assign(out, { handL: arm.wrist, elbowL: arm.pole, handDirL: dir, palmL: palm });
    else Object.assign(out, { handR: arm.wrist, elbowR: arm.pole, handDirR: dir, palmR: palm });
  }
  if (a.batDir && b.batDir) {
    const [d, e] = [rotate(conjugate(from.chest), a.batDir), rotate(conjugate(to.chest), b.batDir)];
    out.batDir = rotate(torso.chest, swingBy({ a: d, b: e, detour: normalize([0, 0.8, 0.6]) }, k));
  }
  return out;
};
