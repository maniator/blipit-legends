import { Bone, Object3D, Quaternion, Vector3 } from "three";

import type { AnimationName } from "./types";

/** Aim a real shoulder/elbow/hand chain at a target without moving the joints. */
function aimBone(bone: Bone, child: Bone, goal: Vector3) {
  if (!bone.parent) return;
  const local = bone.parent.worldToLocal(goal.clone()).sub(bone.position).normalize();
  bone.quaternion.setFromUnitVectors(child.position.clone().normalize(), local);
  bone.updateWorldMatrix(true, true);
}

function solveArm(
  bones: ReadonlyMap<string, Bone>,
  side: string,
  target: Vector3,
  elbowPole: Vector3,
) {
  const shoulder = bones.get(side + "UpperArm");
  const elbow = bones.get(side + "Forearm");
  const hand = bones.get(side + "Hand");
  if (!shoulder || !elbow || !hand) return;
  const start = shoulder.getWorldPosition(new Vector3());
  const middle = elbow.getWorldPosition(new Vector3());
  const end = hand.getWorldPosition(new Vector3());
  const upper = start.distanceTo(middle);
  const lower = middle.distanceTo(end);
  const delta = target.clone().sub(start);
  const distance = Math.max(
    Math.abs(upper - lower) + 0.001,
    Math.min(upper + lower - 0.002, delta.length()),
  );
  const axis = delta.normalize();
  const pole = elbowPole.clone().sub(start);
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
  const joint = start.clone().addScaledVector(axis, along).addScaledVector(pole, bend);
  aimBone(shoulder, elbow, joint);
  aimBone(elbow, hand, start.clone().addScaledVector(axis, distance));
}

function setWorldRotation(object: Object3D, direction: Vector3) {
  const parentWorld = object.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
  const rotation = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction);
  object.quaternion.copy(parentWorld.invert().multiply(rotation));
}

export function setFingerGrip(bones: ReadonlyMap<string, Bone>, closed: boolean) {
  for (const [name, bone] of bones) {
    if (!name.includes("Finger")) continue;
    const sign = name.startsWith("left") ? -1 : 1;
    const thumb = name.includes("Finger1_");
    bone.rotation.y = closed ? sign * (thumb ? -0.32 : 0.72) : sign * 0.12;
  }
}

/** Coordinate both arms with one bat, extending through contact. */
export function poseBat(
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  animation: AnimationName,
  progress: number,
  leftHanded: boolean,
) {
  const bat = model.getObjectByName("baseballBat");
  const chest = bones.get("upperChest");
  if (!bat || !chest) return;
  const active = animation !== "run" && animation !== "walk" && animation !== "slide";
  bat.visible = active;
  if (!active) return;
  const side = leftHanded ? 1 : -1;
  const swing = animation === "swing" ? Math.max(0, Math.sin(progress * Math.PI)) : 0;
  const check = animation === "check" ? Math.max(0, Math.sin(progress * Math.PI)) * 0.32 : 0;
  const amount = swing + check;
  const grip = new Vector3(
    side * (0.15 - amount * 0.26),
    0.17 - amount * 0.1,
    0.21 + amount * 0.16,
  );
  const top = grip
    .clone()
    .add(new Vector3(side * (0.11 - amount * 0.3), 0.38 - amount * 0.32, -0.06 + amount * 0.18));
  chest.localToWorld(grip);
  chest.localToWorld(top);
  const direction = top.sub(grip).normalize();
  const rightTarget = grip.clone().addScaledVector(direction, leftHanded ? 0.077 : 0);
  const leftTarget = grip.clone().addScaledVector(direction, leftHanded ? 0 : 0.077);
  const rightPole = chest.localToWorld(new Vector3(-0.45, 0.02, -0.08));
  const leftPole = chest.localToWorld(new Vector3(0.45, 0.02, -0.08));
  solveArm(bones, "right", rightTarget, rightPole);
  solveArm(bones, "left", leftTarget, leftPole);
  const primary = bones.get(leftHanded ? "leftHand" : "rightHand");
  if (primary) {
    // Orient the bat around the actual grip rather than the player's wrist.
    setWorldRotation(bat, direction);
    const offset = primary.worldToLocal(grip.clone().addScaledVector(direction, -0.055));
    bat.position.copy(offset);
  }
}
