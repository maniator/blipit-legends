import { Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import type { Vec3 } from "../../model/types";
import { gripHandle, solveLimb } from "../grip";

const { smoothstep, clamp } = MathUtils;
export type Side = "left" | "right";
export interface Body {
  group: Object3D;
  model: Object3D;
  bones: Map<string, Bone>;
  sign: number;
  front: Side;
  rear: Side;
  head: Bone;
  neck: Bone;
  chest: Bone;
  spine: Bone;
  bat?: Object3D;
  mitt?: Object3D;
  brush?: Object3D;
  sleeve?: Object3D;
}
export function collectBody(group: Object3D, handedness: "L" | "R"): Body | undefined {
  const bones = new Map<string, Bone>();
  group.traverse((node) => {
    if (node instanceof Bone) bones.set(node.name, node);
  });
  if (!bones.has("head")) return;
  const sign = handedness === "L" ? -1 : 1;
  return {
    group,
    model: group.children[0],
    bones,
    sign,
    front: sign === 1 ? "left" : "right",
    rear: sign === 1 ? "right" : "left",
    head: bones.get("head")!,
    neck: bones.get("neck")!,
    chest: bones.get("upperChest")!,
    spine: bones.get("spine")!,
    bat: group.getObjectByName("baseballBat"),
    mitt: group.getObjectByName("fieldingGlove"),
    brush: group.getObjectByName("plateBrush"),
    sleeve: group.getObjectByName("trainingSleeve"),
  };
}

export const envelope = (t: number) => smoothstep(t, 0, 0.41) * (1 - smoothstep(t, 0.57, 1));

/** Turn relative to the actor's real heading, splitting a long look between
 * the head and shoulders. A glance never yanks the neck around a full turn. */
export function look(body: Body, { target, weight }: { target: Vec3; weight: number }) {
  const { group, neck, chest, head } = body;
  const relative = group.worldToLocal(new Vector3(...target));
  const yaw = Math.atan2(relative.x, relative.z);
  const turn = clamp(yaw, -1.65, 1.65);
  const ribs = turn * 0.28;
  chest.rotation.y += weight * (ribs - chest.rotation.y);
  neck.rotation.y += weight * (turn - ribs - neck.rotation.y);
  const pitch = Math.atan2(1.55 - relative.y, Math.hypot(relative.x, relative.z));
  head.rotation.x += clamp(pitch, -0.6, 0.32) * weight;
}

interface Reach {
  side: Side;
  point: Vector3;
  axis: Vector3;
  outward: Vector3;
  pole: Vector3;
  weight: number;
}

/** Blend into a solved contact, preserving the authored wrist roll and elbow
 * bend at both ends. All targets follow the posed garment or equipment. */
export function reach(body: Body, { side, point, axis, outward, pole, weight }: Reach) {
  const { bones } = body;
  const joints = ["UpperArm", "Forearm", "Hand"].map((k) => bones.get(side + k)!);
  const prior = joints.map((j) => j.quaternion.clone());
  gripHandle(bones, side, point, axis, outward, pole);
  joints.forEach((j, i) => j.quaternion.slerp(prior[i], 1 - weight));
}

interface Plant {
  drop: number;
  front?: number;
  rear?: number;
  length?: number;
  sway?: number;
}

/** Lower the pelvis while keeping both soles locked. A shuffle moves
 * one cleat at a time, with the weight supported on the opposite leg. */
export function plant(body: Body, { drop, front = 0, rear = 0, length = 1, sway = 0 }: Plant) {
  const { group, model, bones } = body;
  const shift = new Vector3(sway, -drop, -(front + rear) / 2);
  const travel = shift.clone().applyQuaternion(group.quaternion);
  model.position.add(shift);
  const orientation = new Quaternion();
  for (const side of [body.front, body.rear]) {
    const thigh = bones.get(side + "Thigh")!,
      shin = bones.get(side + "Shin")!,
      foot = bones.get(side + "Foot")!;
    const point = foot.getWorldPosition(new Vector3()).sub(travel);
    const step = side === body.front ? front : rear;
    if (step) {
      group.worldToLocal(point);
      point.z -= step;
      point.y += 0.069 * Math.sin((Math.PI * step) / length);
      group.localToWorld(point);
    }
    const direction = side === "left" ? 1 : -1;
    const pole = group.localToWorld(new Vector3(direction * 0.23, 0.43, 0.81 + shift.z));
    orientation.copy(thigh.quaternion).multiply(shin.quaternion).multiply(foot.quaternion);
    solveLimb(thigh, shin, foot, point, pole);
    foot.quaternion.copy(thigh.quaternion).multiply(shin.quaternion).invert().multiply(orientation);
  }
  return shift;
}
