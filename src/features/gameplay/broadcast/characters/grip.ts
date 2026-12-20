import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from "three";

import type { AnimationName, CharacterRole } from "./types";

type Side = "left" | "right";

/** Solve in the joint parent's space. Non-uniform body scales distort the
 * lengths of bones in world space and otherwise leave the hand off target. */
export function solveArm(
  bones: ReadonlyMap<string, Bone>,
  side: Side,
  target: Vector3,
  elbowPole: Vector3,
) {
  const shoulder = bones.get(side + "UpperArm");
  const elbow = bones.get(side + "Forearm");
  const hand = bones.get(side + "Hand");
  if (shoulder && elbow && hand) solveLimb(shoulder, elbow, hand, target, elbowPole);
}

/** The same model-space two-link solver drives cleat plants and hand sockets. */
export function solveLimb(
  shoulder: Bone,
  elbow: Bone,
  hand: Bone,
  target: Vector3,
  elbowPole: Vector3,
) {
  const parent = shoulder.parent;
  if (!parent) return;
  const upper = elbow.position.length();
  const lower = hand.position.length();
  const delta = parent.worldToLocal(target.clone()).sub(shoulder.position);
  const pole = parent.worldToLocal(elbowPole.clone()).sub(shoulder.position);
  const joint = bendJoint(upper, lower, delta, pole);
  shoulder.quaternion.setFromUnitVectors(
    elbow.position.clone().normalize(),
    joint.clone().normalize(),
  );
  const forearm = delta.sub(joint).applyQuaternion(shoulder.quaternion.clone().invert());
  elbow.quaternion.setFromUnitVectors(hand.position.clone().normalize(), forearm.normalize());
}

/** Return the bend point in rig space. Clamp delta to the reachable span
 * in place and use the supplied pole as scratch space. */
export function bendJoint(upper: number, lower: number, delta: Vector3, pole: Vector3) {
  const distance = Math.max(
    Math.abs(upper - lower) + 0.001,
    Math.min(upper + lower - 0.001, delta.length()),
  );
  const axis = delta.normalize();
  pole.addScaledVector(axis, -pole.dot(axis)).normalize();
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
  const joint = axis.clone().multiplyScalar(along).addScaledVector(pole, bend);
  axis.multiplyScalar(distance);
  return joint;
}

function setWorldQuaternion(object: Object3D, rotation: Quaternion) {
  // Ancestors include the athlete's non-uniform build. Decomposing
  // their world matrix can flip the palm as the forearm rolls over.
  const parentWorld = new Quaternion();
  for (let parent = object.parent; parent; parent = parent.parent)
    parentWorld.premultiply(parent.quaternion);
  object.quaternion.copy(parentWorld.invert().multiply(rotation));
}

interface HandAxes {
  inGlove: boolean;
  long: Vector3;
  across: Vector3;
  normal: Vector3;
  inverseBasis: Quaternion;
  fingers: { bone: Bone; axis: Vector3; angle: number; gripAxis: Vector3; gripAngle: number }[];
}

const handAxesCache = new WeakMap<Bone, HandAxes>();

// Proximal and distal flexion by digit, thumb to pinky. Each pair wraps
// its own length of phalanx around the 28 mm handle on the exported rig.
const handleCurl = [21, 83, 50, 54, 48, 66, 46, 60, 34, 50].map(
  (degrees) => (degrees * Math.PI) / 180,
);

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
    // Opposition originates at the thumb base. Rotate across the palm
    // as well as flexing so the thumb pad meets the grip by the index.
    const gripAxis =
      digit === 1
        ? long
            .clone()
            .addScaledVector(across, -0.8)
            .addScaledVector(normal, 1.05)
            .normalize()
            .multiplyScalar(side === "left" ? 1 : -1)
        : axis;
    const index = (digit - 1) * 2;
    fingers.push({
      bone: first,
      axis,
      angle: digit === 1 ? 0.45 : 0.85,
      gripAxis,
      gripAngle: handleCurl[index],
    });
    fingers.push({
      bone: second,
      axis,
      angle: digit === 1 ? 0.32 : 0.96,
      gripAxis: axis,
      gripAngle: handleCurl[index + 1],
    });
  }
  const result = {
    inGlove: Boolean(hand.getObjectByName("fieldingGlove")),
    long,
    across,
    normal,
    inverseBasis,
    fingers,
  };
  handAxesCache.set(hand, result);
  return result;
}

const callLift = (progress: number) => Math.min(1, Math.sin(Math.PI * progress) * 1.16) ** 2;

export function setFingerGrip(
  bones: ReadonlyMap<string, Bone>,
  role: CharacterRole,
  animation: AnimationName,
  progress: number,
  guard = 0,
) {
  const flexion =
    animation === "run"
      ? 0.86
      : animation === "walk"
        ? 0.47
        : ["batter", "catcher", "pitcher", "fielder"].includes(role)
          ? 1
          : 0.15;
  for (const side of ["left", "right"] as const) {
    const axes = getHandAxes(bones, side);
    // Fingers extend into the stalls of the fielding glove. Clenching a
    // bare fist here pushes the fingertips out through the leather pocket.
    if (!axes) continue;
    const brace = animation === "dive" && !axes.inGlove;
    const strike = role === "umpire" && animation === "call" && side === "right";
    const curl = strike
      ? flexion + (1 - flexion) * callLift(progress)
      : brace
        ? -0.17
        : axes.inGlove
          ? 0.15
          : flexion * (1 - 0.82 * guard);
    for (const finger of axes.fingers) {
      // Spread the opposed thumb alongside the palm for ground support.
      if (brace && finger === axes.fingers[0])
        finger.bone.quaternion.setFromAxisAngle(axes.long, side === "left" ? -0.83 : 0.83);
      else finger.bone.quaternion.setFromAxisAngle(finger.axis, finger.angle * curl);
    }
  }
}

const gripAlong = 0.081;
const gripDepth = 0.038;

/** Align the hand's palm to a cylindrical handle, rather than pinning the wrist through it. */
export function gripHandle(
  bones: ReadonlyMap<string, Bone>,
  side: Side,
  grip: Vector3,
  direction: Vector3,
  outward: Vector3,
  elbowPole: Vector3,
  wrap = 0,
  opening = 0,
) {
  const wrist = bones.get(side + "Hand");
  const axes = getHandAxes(bones, side);
  if (!wrist || !axes) return;
  const normal = outward.clone().negate();
  normal.addScaledVector(direction, -normal.dot(direction)).normalize();
  const elbow = bones.get(side + "Forearm");
  if (wrap && elbow) {
    // Preview the elbow at this grip station. Roll around the shaft with
    // the forearm, retaining the chest hint as the arm lines up with the bat.
    solveArm(bones, side, grip, elbowPole);
    const reach = grip.clone().sub(elbow.getWorldPosition(new Vector3()));
    const roll = direction.clone().cross(reach);
    normal.addScaledVector(roll, (side === "left" ? -7.5 : 7.5) * wrap).normalize();
  }
  const cross = normal.clone().multiplyScalar(side === "left" ? 1 : -1);
  const forward = direction.clone().cross(cross).normalize();
  const rotation = new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(forward, direction, cross))
    .multiply(axes.inverseBasis);
  for (const finger of axes.fingers) {
    // Uncurl as the handle clears the fingertips. Leave a loose bend
    // until locomotion takes over on the first step out of the box.
    finger.bone.quaternion.setFromAxisAngle(
      finger.gripAxis,
      finger.gripAngle * (1 - 0.8 * opening),
    );
  }
  const target = grip
    .clone()
    .addScaledVector(forward, -gripAlong)
    .addScaledVector(normal, -gripDepth);
  solveArm(bones, side, target, elbowPole);
  if (wrap && elbow) {
    // Let a jammed hitter grip slightly diagonally across the palm.
    // The refit below keeps the center of the grip on the handle.
    const arm = wrist
      .getWorldPosition(new Vector3())
      .sub(elbow.getWorldPosition(new Vector3()))
      .normalize();
    const ease = Math.min(0.39, Math.max(0, arm.angleTo(forward) - 1.43) * 1.1) * wrap;
    if (ease) {
      const axis = forward.clone().cross(arm).normalize();
      rotation.premultiply(new Quaternion().setFromAxisAngle(axis, ease));
    }
  }
  setWorldQuaternion(wrist, rotation);
  // Refit once after applying the actor's non-uniform build. The bat stays
  // rigid while the rig can be taller than it is broad.
  const anchor = wrist.localToWorld(
    axes.long.clone().multiplyScalar(gripAlong).addScaledVector(axes.normal, gripDepth),
  );
  target.add(grip).sub(anchor);
  solveArm(bones, side, target, elbowPole);
  setWorldQuaternion(wrist, rotation);
  wrist.updateWorldMatrix(true, true);
}

export function facePalm(
  bones: ReadonlyMap<string, Bone>,
  side: Side,
  normal: Vector3,
  long: Vector3,
) {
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
  const foul = animation === "foul-call";
  const call = (animation === "call" || foul) && role === "umpire";
  if (!ready && !call && !(role === "catcher" && animation === "receive")) return;
  const gloveSide = leftHanded ? "right" : "left";
  const throwSide = leftHanded ? "left" : "right";
  const sign = leftHanded ? -1 : 1;
  const chestRotation = chest.getWorldQuaternion(new Quaternion());
  const up = new Vector3(0, 1, 0).applyQuaternion(chestRotation);
  if (role === "pitcher" && ready) {
    const settle = animation === "idle" ? Math.sin(progress * Math.PI) ** 4 : 0;
    const glove = chest.localToWorld(
      new Vector3(sign * 0.018, -0.035 - settle * 0.118, 0.365 - settle * 0.045),
    );
    const throwing = chest.localToWorld(
      new Vector3(-sign * 0.035, -0.065 - settle * 0.118, 0.225 - settle * 0.045),
    );
    solveArm(bones, gloveSide, glove, chest.localToWorld(new Vector3(sign * 0.44, -0.3, 0.03)));
    solveArm(bones, throwSide, throwing, chest.localToWorld(new Vector3(-sign * 0.44, -0.3, 0.03)));
    facePalm(bones, gloveSide, new Vector3(0, 0, -1).applyQuaternion(chestRotation), up);
    facePalm(bones, throwSide, new Vector3(0, 0, 1).applyQuaternion(chestRotation), up);
  } else if (role === "catcher" && (ready || animation === "receive")) {
    const reach = animation === "receive" ? Math.sin(progress * Math.PI) * 0.05 : 0;
    const target = animation === "idle" ? Math.sin(progress * 2 * Math.PI) : 0;
    const glove = chest.localToWorld(
      new Vector3(sign * (0.085 + target * 0.095), -0.13 - 0.04 * target * target, 0.32 + reach),
    );
    const throwing = chest.localToWorld(new Vector3(-sign * 0.16, -0.34, -0.01));
    solveArm(bones, gloveSide, glove, chest.localToWorld(new Vector3(sign * 0.42, -0.23, 0.12)));
    solveArm(
      bones,
      throwSide,
      throwing,
      chest.localToWorld(new Vector3(-sign * 0.38, -0.14, -0.07)),
    );
    facePalm(bones, gloveSide, new Vector3(0, 0, 1).applyQuaternion(chestRotation), up);
  } else if (role === "umpire" && (ready || call)) {
    for (const side of ["left", "right"] as const) {
      const shin = bones.get(side + "Shin");
      const direction = side === "left" ? 1 : -1;
      if (!shin) continue;
      const knee = shin.localToWorld(new Vector3(0, 0.075, 0.055));
      const lift = call ? callLift(progress) : 0;
      const signal = foul
        ? new Vector3(direction * 0.32, 0.49, 0.08)
        : side === "right"
          ? new Vector3(-0.55, 0.31, 0.13)
          : new Vector3(0.27, -0.26, 0.2);
      knee.lerp(chest.localToWorld(signal), lift);
      solveArm(bones, side, knee, chest.localToWorld(new Vector3(direction * 0.38, -0.24, 0.04)));
      const wrist = bones.get(side + "Hand");
      if (wrist && side === "right") wrist.rotation.x = -lift * 0.27;
    }
  }
}
