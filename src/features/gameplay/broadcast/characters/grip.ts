import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from "three";

import type { AnimationName, CharacterRole } from "./types";

type Side = "left" | "right";

/** Aim a real shoulder/elbow/hand chain at a target without moving the joints. */
function aimBone(bone: Bone, child: Bone, goal: Vector3) {
  if (!bone.parent) return;
  const local = bone.parent.worldToLocal(goal.clone()).sub(bone.position).normalize();
  bone.quaternion.setFromUnitVectors(child.position.clone().normalize(), local);
  bone.updateWorldMatrix(true, true);
}

function solveArm(
  bones: ReadonlyMap<string, Bone>,
  side: Side,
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

function setWorldQuaternion(object: Object3D, rotation: Quaternion) {
  const parentWorld = object.parent?.getWorldQuaternion(new Quaternion()) ?? new Quaternion();
  object.quaternion.copy(parentWorld.invert().multiply(rotation));
}

interface HandAxes {
  long: Vector3;
  across: Vector3;
  normal: Vector3;
  inverseBasis: Quaternion;
  fingers: { bone: Bone; axis: Vector3; angle: number }[];
}

const handAxesCache = new WeakMap<Bone, HandAxes>();

/** The exported skeleton's joint axes are not aligned to finger flexion.
 * Build anatomically meaningful axes from MCP and phalanx rest positions. */
function getHandAxes(bones: ReadonlyMap<string, Bone>, side: Side) {
  const hand = bones.get(side + "Hand");
  const index = bones.get(side + "Finger2_1");
  const little = bones.get(side + "Finger5_1");
  if (!hand || !index || !little) return;
  const cached = handAxesCache.get(hand);
  if (cached) return cached;
  const long = new Vector3();
  for (let digit = 2; digit <= 5; digit++) {
    const knuckle = bones.get(side + "Finger" + digit + "_1");
    if (knuckle) long.add(knuckle.position);
  }
  long.normalize();
  const across = index.position.clone().sub(little.position);
  across.addScaledVector(long, -across.dot(long)).normalize();
  const cross = long.clone().cross(across);
  const normal = cross.clone().multiplyScalar(side === "left" ? 1 : -1);
  const inverseBasis = new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(long, across, cross))
    .invert();
  const fingers: HandAxes["fingers"] = [];
  for (let digit = 1; digit <= 5; digit++) {
    const first = bones.get(side + "Finger" + digit + "_1");
    const second = bones.get(side + "Finger" + digit + "_2");
    if (!first || !second) continue;
    const bend = normal.clone();
    if (digit === 1) bend.addScaledVector(across, -0.8);
    const axis = second.position.clone().cross(bend).normalize();
    fingers.push({ bone: first, axis, angle: digit === 1 ? 0.45 : 0.85 });
    fingers.push({ bone: second, axis, angle: digit === 1 ? 0.32 : 0.96 });
  }
  const result = { long, across, normal, inverseBasis, fingers };
  handAxesCache.set(hand, result);
  return result;
}

export function setFingerGrip(bones: ReadonlyMap<string, Bone>, closed: boolean) {
  for (const side of ["left", "right"] as const) {
    const axes = getHandAxes(bones, side);
    for (const finger of axes?.fingers ?? []) {
      finger.bone.quaternion.setFromAxisAngle(finger.axis, finger.angle * (closed ? 1 : 0.15));
    }
  }
}

/** Align the hand's palm to a cylindrical handle, rather than pinning the wrist through it. */
function gripHandle(
  bones: ReadonlyMap<string, Bone>,
  side: Side,
  grip: Vector3,
  direction: Vector3,
  outward: Vector3,
  elbowPole: Vector3,
) {
  const wrist = bones.get(side + "Hand");
  const axes = getHandAxes(bones, side);
  if (!wrist || !axes) return;
  const normal = outward.clone().negate();
  normal.addScaledVector(direction, -normal.dot(direction)).normalize();
  const cross = normal.clone().multiplyScalar(side === "left" ? 1 : -1);
  const forward = direction.clone().cross(cross).normalize();
  const rotation = new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(forward, direction, cross))
    .multiply(axes.inverseBasis);
  const target = grip.clone().addScaledVector(forward, -0.078).addScaledVector(normal, -0.027);
  solveArm(bones, side, target, elbowPole);
  setWorldQuaternion(wrist, rotation);
  wrist.updateWorldMatrix(true, true);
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
    0.14 - amount * 0.1,
    0.26 + amount * 0.16,
  );
  const top = grip
    .clone()
    .add(new Vector3(side * (0.18 - amount * 0.38), 0.36 - amount * 0.3, -0.1 + amount * 0.25));
  chest.localToWorld(grip);
  chest.localToWorld(top);
  const direction = top.sub(grip).normalize();
  const rightTarget = grip.clone().addScaledVector(direction, leftHanded ? 0.085 : 0);
  const leftTarget = grip.clone().addScaledVector(direction, leftHanded ? 0 : 0.085);
  const chestRotation = chest.getWorldQuaternion(new Quaternion());
  const rightOut = new Vector3(-1, 0, 0).applyQuaternion(chestRotation);
  const leftOut = new Vector3(1, 0, 0).applyQuaternion(chestRotation);
  const rightPole = chest.localToWorld(new Vector3(-0.48, 0.08, -0.04));
  const leftPole = chest.localToWorld(new Vector3(0.48, -0.04, -0.02));
  gripHandle(bones, "right", rightTarget, direction, rightOut, rightPole);
  gripHandle(bones, "left", leftTarget, direction, leftOut, leftPole);
  const primary = bones.get(leftHanded ? "leftHand" : "rightHand");
  if (primary) {
    // Orient the bat around the actual grip rather than the player's wrist.
    setWorldQuaternion(bat, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction));
    const offset = primary.worldToLocal(grip.clone().addScaledVector(direction, -0.055));
    bat.position.copy(offset);
  }
}

function facePalm(bones: ReadonlyMap<string, Bone>, side: Side, normal: Vector3, long: Vector3) {
  const wrist = bones.get(side + "Hand");
  const axes = getHandAxes(bones, side);
  if (!wrist || !axes) return;
  const cross = normal.clone().multiplyScalar(side === "left" ? 1 : -1);
  const across = cross.clone().cross(long).normalize();
  const forward = across.clone().cross(cross).normalize();
  setWorldQuaternion(
    wrist,
    new Quaternion()
      .setFromRotationMatrix(new Matrix4().makeBasis(forward, across, cross))
      .multiply(axes.inverseBasis),
  );
  wrist.updateWorldMatrix(true, true);
}

/** Keep receiving/ready hands in meaningful places instead of unconstrained Euler poses. */
export function poseReadyHands(
  bones: ReadonlyMap<string, Bone>,
  role: CharacterRole,
  animation: AnimationName,
  progress: number,
  leftHanded: boolean,
) {
  const chest = bones.get("upperChest");
  if (!chest) return;
  const ready = animation === "idle" || animation === "prepare";
  if (role !== "pitcher" && role !== "catcher" && role !== "umpire") return;
  if (!ready && !(role === "catcher" && animation === "receive")) return;
  const gloveSide = leftHanded ? "right" : "left";
  const throwSide = leftHanded ? "left" : "right";
  const sign = leftHanded ? -1 : 1;
  const chestRotation = chest.getWorldQuaternion(new Quaternion());
  const up = new Vector3(0, 1, 0).applyQuaternion(chestRotation);
  if (role === "pitcher" && ready) {
    const glove = chest.localToWorld(new Vector3(sign * 0.018, -0.035, 0.24));
    const throwing = chest.localToWorld(new Vector3(-sign * 0.058, -0.065, 0.21));
    solveArm(bones, gloveSide, glove, chest.localToWorld(new Vector3(sign * 0.44, -0.3, 0.03)));
    solveArm(bones, throwSide, throwing, chest.localToWorld(new Vector3(-sign * 0.44, -0.3, 0.03)));
    facePalm(bones, gloveSide, new Vector3(0, 0, -1).applyQuaternion(chestRotation), up);
    facePalm(bones, throwSide, new Vector3(0, 0, 1).applyQuaternion(chestRotation), up);
  } else if (role === "catcher" && (ready || animation === "receive")) {
    const reach = animation === "receive" ? Math.sin(progress * Math.PI) * 0.05 : 0;
    const glove = chest.localToWorld(new Vector3(sign * 0.085, -0.13, 0.32 + reach));
    const throwing = chest.localToWorld(new Vector3(-sign * 0.16, -0.34, -0.01));
    solveArm(bones, gloveSide, glove, chest.localToWorld(new Vector3(sign * 0.42, -0.23, 0.12)));
    solveArm(
      bones,
      throwSide,
      throwing,
      chest.localToWorld(new Vector3(-sign * 0.38, -0.14, -0.07)),
    );
    facePalm(bones, gloveSide, new Vector3(0, 0, 1).applyQuaternion(chestRotation), up);
  } else if (role === "umpire" && ready) {
    for (const side of ["left", "right"] as const) {
      const shin = bones.get(side + "Shin");
      const direction = side === "left" ? 1 : -1;
      if (!shin) continue;
      const knee = shin.localToWorld(new Vector3(0, 0.075, 0.055));
      solveArm(bones, side, knee, chest.localToWorld(new Vector3(direction * 0.38, -0.24, 0.04)));
    }
  }
}
