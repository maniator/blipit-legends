import { type Bone, MathUtils, Quaternion, type SkinnedMesh, Vector3 } from "three";

import type { PursuitSteps } from "../model/types";
import type { BonePose } from "./types";

const { smoothstep } = MathUtils;
const turn = 2 * Math.PI;
const pitchAxis = new Vector3(1, 0, 0);
const planted = new Quaternion();

/** The exported studs inherit some shin rotation and shear under load.
 * Transfer that weight to the ankle, fading out through the shoe upper. */
export function prepareCleats(shoe: SkinnedMesh) {
  const { position, skinIndex, skinWeight } = shoe.geometry.attributes;
  const { bones, boneInverses } = shoe.skeleton;
  const point = new Vector3();
  for (const side of ["left", "right"]) {
    const shin = bones.findIndex((b) => b.name === side + "Shin");
    const foot = bones.findIndex((b) => b.name === side + "Foot");
    const toe = bones.findIndex((b) => b.name === side + "Toe");
    if (shin < 0 || foot < 0) continue;
    for (let i = 0; i < position.count; i++) {
      let from = -1,
        to = -1;
      for (let k = 0; k < 4; k++) {
        const joint = skinIndex.getComponent(i, k);
        if (joint === shin) from = k;
        if (joint === foot || (to < 0 && joint === toe)) to = k;
      }
      if (from < 0 || to < 0) continue;
      point.fromBufferAttribute(position, i).applyMatrix4(boneInverses[foot]);
      const old = skinWeight.getComponent(i, from);
      const retained = old * smoothstep(point.y, -0.045, 0.018);
      skinWeight.setComponent(i, from, retained);
      skinWeight.setComponent(i, to, skinWeight.getComponent(i, to) + old - retained);
    }
  }
}

/** The pose sampler wraps after two walking cycles or three running cycles. */
function phase(progress: number, walk: boolean) {
  return (progress * (walk ? 2 : 3)) % 1;
}

const armLead = 0.11;

/** At mid-support the hands pass the hips. A half-step later the
 * planted side drives its arm forward as the opposite leg reaches.
 * The pose sampler mirrors the arms for a left-handed thrower. */
export function pursuitProgress({ phase, leftFirst }: PursuitSteps, mirror: boolean) {
  const cycle = (phase + (leftFirst === mirror ? 1 : 0)) / 2;
  return ((cycle + 0.25 - armLead) % 1) / 3;
}

export function locomotion(progress: number, walk: boolean): BonePose {
  const wave = -Math.cos(turn * (phase(progress, walk) + armLead));
  const swing = wave * (walk ? 0.39 : 0.8);
  const lean = walk ? 0.05 : 0.19;
  const elbow = walk ? -0.36 : 0.58;
  const reach = walk ? 0.22 : 0.08;
  const turnIn = walk ? 0.38 : 0.48;
  const drive = wave * (walk ? 0.11 : 0.23);
  return {
    spine: [lean, 0, 0],
    upperChest: [0, -wave * 0.14, wave * 0.025],
    neck: [-lean * 0.78, wave * 0.12, -wave * 0.025],
    leftUpperArm: [reach - swing, -turnIn - drive, -0.38],
    rightUpperArm: [reach + swing, turnIn - drive, 0.38],
    leftForearm: [-elbow - wave * 0.14, 0, 0],
    rightForearm: [-elbow + wave * 0.14, 0, 0],
  };
}

/** Depth below the ankle, forward offset and half-width of the v1
 * studs from heel to toe, in the shoe's unscaled local frame. */
export const soleProfile = [
  // At a steep feet-first plant the back of the heel takes the load.
  [0.069, -0.071, 0.01],
  [0.078, -0.062, 0.015],
  [0.079, -0.06, 0.02],
  [0.084, -0.035, 0.023],
  [0.089, 0.104, 0.033],
  [0.088, 0.139, 0.032],
  [0.079, 0.193, 0.021],
  [0.075, 0.205, 0.011],
] as const;

/** Take the lowest point as the foot rolls over the studs. */
export function soleHeight(c: number, s: number, lateral = 0) {
  let height = -Infinity;
  for (const [depth, z, halfWidth] of soleProfile)
    height = Math.max(height, depth * c + z * s + halfWidth * Math.abs(lateral));
  return height;
}

function step(p: number, walk: boolean, depth: number) {
  const push = walk ? 0.58 : 0.28;
  const stride = (walk ? 1.475 : 3.05) / depth;
  const angle = walk
    ? -0.22 * (1 - smoothstep(p, 0, 0.14)) +
      0.67 * (smoothstep(p, 0.38, 0.62) - smoothstep(p, 0.65, 0.86)) -
      0.22 * smoothstep(p, 0.79, 0.96)
    : 0.03 +
      0.75 * smoothstep(p, 0.14, 0.3) +
      0.36 * smoothstep(p, 0.27, 0.42) -
      1.11 * smoothstep(p, 0.49, 0.88);
  const lift = walk
    ? 0.082 * smoothstep(p, push, 0.74) * (1 - smoothstep(p, 0.78, 1))
    : smoothstep(p, push, 0.46) *
      (0.2 * (1 - smoothstep(p, 0.49, 0.79)) + 0.135 * (1 - smoothstep(p, 0.88, 1)));
  const c = Math.cos(angle),
    s = Math.sin(angle);
  // In support the ankle retreats exactly as fast as the root advances.
  // The swing takes it to the next footprint with matched endpoint speed.
  const roll = (angle < 0 ? -0.06 : 0.205) * (1 - c) + 0.075 * s;
  const z = (walk ? 0.345 : 0.32) + stride * (smoothstep(p, push, 1) - p) + roll;
  return { y: soleHeight(c, s) + lift, z, angle };
}

/** Solve in the unscaled model frame. The hip is neutral here so both
 * knees can bend forward while the shoulders counter-rotate independently. */
export function plantStride(
  bones: ReadonlyMap<string, Bone>,
  progress: number,
  walk: boolean,
  mirror: boolean,
  depth: number,
  strideWeight = 1,
) {
  const hips = bones.get("hips")!;
  const t = phase(progress, walk);
  const hipHeight = walk
    ? 0.882 - 0.028 * Math.cos(2 * turn * (t - 0.02))
    : 0.858 - 0.044 * Math.cos(2 * turn * (t - 0.125));
  for (const side of ["left", "right"] as const) {
    const thigh = bones.get(side + "Thigh"),
      shin = bones.get(side + "Shin"),
      foot = bones.get(side + "Foot");
    if (!thigh || !shin || !foot) continue;
    const left = side === "left";
    const p = (t + (left === mirror ? 0.5 : 0)) % 1;
    const { y, z, angle } = step(p, walk, depth);
    const target = new Vector3(
      (left ? 1 : -1) * (walk ? 0.092 : 0.065),
      y - hipHeight,
      z - hips.position.z,
    ).sub(thigh.position);
    const upper = shin.position.length(),
      lower = foot.position.length();
    const distance = Math.min(target.length(), upper + lower - 0.001);
    const axis = target.normalize();
    const pole = new Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize();
    const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
    const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
    const knee = axis.clone().multiplyScalar(along).addScaledVector(pole, bend);
    thigh.quaternion.setFromUnitVectors(
      shin.position.clone().normalize(),
      knee.clone().normalize(),
    );
    const calf = axis.multiplyScalar(distance).sub(knee).normalize();
    const inverse = thigh.quaternion.clone().invert();
    shin.quaternion.setFromUnitVectors(
      foot.position.clone().normalize(),
      calf.applyQuaternion(inverse),
    );
    foot.quaternion
      .copy(shin.quaternion)
      .invert()
      .multiply(inverse)
      .multiply(new Quaternion().setFromAxisAngle(pitchAxis, angle));
    if (strideWeight < 1) {
      for (const joint of [thigh, shin, foot]) joint.quaternion.slerp(planted, 1 - strideWeight);
    }
  }
  return hipHeight - hips.position.y;
}
