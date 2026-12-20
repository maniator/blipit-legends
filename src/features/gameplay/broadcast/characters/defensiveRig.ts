import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_TOP, FIRST_SHIFT, INFIELD_HEIGHT } from "../model/field";
import type { AnimatedPlayer, HandTargets, Vec3 } from "../model/types";
import { baseFootwork } from "./baseFootwork";
import { flightGaze } from "./flightGaze";
import { soleHeight } from "./gait";
import { solveArm, solveLimb } from "./grip";

type Fielding = NonNullable<AnimatedPlayer["defense"]>;

/** A deterministic additive layer on top of the current stride or catch.
 * Angles are relative to this frame's body heading, never the next play. */
export function defensiveRig(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
) {
  const sign = mirror ? -1 : 1;
  const side = mirror ? "left" : "right";
  const shoulder = bones.get(side + "UpperArm");
  const elbow = bones.get(side + "Forearm");
  const hand = bones.get(side + "Hand");
  const palm = hand?.getObjectByName("throwingPalm");
  const fingers = [...bones.values()].filter((bone) => bone.name.startsWith(side + "Finger"));
  const rest = new Quaternion();
  const neck = bones.get("neck");
  const chest = bones.get("upperChest");
  const point = new Vector3(),
    target = new Vector3(),
    pole = new Vector3();
  const orientation = new Quaternion();
  const yaw = new Quaternion(),
    vertical = new Vector3(0, 1, 0);
  const cleats = [bones.get("leftFoot"), bones.get("rightFoot")];

  function squareFeet() {
    for (const foot of cleats) {
      if (!foot) continue;
      orientation.identity();
      for (let joint = foot.parent; joint && joint !== model; joint = joint.parent)
        orientation.premultiply(joint.quaternion);
      foot.quaternion.copy(orientation.invert());
    }
  }

  /** Mixing rotations changes the low point of the shoe. Clear the
   * actual tread before solving the arm targets, preserving airborne steps. */
  function ground(height = 0) {
    let floor = 0;
    for (const foot of cleats) {
      if (!foot) continue;
      group.worldToLocal(foot.getWorldPosition(point));
      const matrix = foot.matrixWorld.elements;
      floor = Math.min(floor, point.y - height - soleHeight(matrix[5], -matrix[9], matrix[1]));
    }
    model.position.y -= floor;
  }

  function ready(weight: number) {
    // Split the feet and sit back into the hips. Compensate at both
    // ankles and at the neck so the sole stays flat and eyes stay level.
    for (const leg of ["left", "right"]) {
      const direction = leg === "left" ? 1 : -1;
      const thigh = bones.get(leg + "Thigh"),
        shin = bones.get(leg + "Shin");
      const foot = bones.get(leg + "Foot");
      if (!thigh || !shin || !foot) continue;
      thigh.rotation.x -= 0.36 * weight;
      thigh.rotation.z += direction * 0.21 * weight;
      shin.rotation.x += 0.72 * weight;
      foot.rotation.x -= 0.36 * weight;
      foot.rotation.z -= direction * 0.21 * weight;
    }
    if (chest) chest.rotation.x += 0.29 * weight;
    if (neck) neck.rotation.x -= 0.27 * weight;
  }

  function plant(bag: Vec3, weight: number) {
    // The runner-side foot stays clear of the throwing lane. Reach with
    // the glove-side foot while the other cleat holds the edge of the bag.
    const sink = weight * 0.195 * model.scale.y;
    model.position.y -= sink;
    model.position.z += weight * FIRST_SHIFT;
    if (chest) chest.rotation.x += weight * 0.31;
    for (const leg of ["left", "right"]) {
      const thigh = bones.get(leg + "Thigh"),
        shin = bones.get(leg + "Shin");
      const foot = bones.get(leg + "Foot");
      if (!thigh || !shin || !foot) continue;
      const anchor = leg === side;
      if (anchor) {
        group.worldToLocal(target.fromArray(bag));
        target.z += 0.031;
        target.x -= sign * 0.067;
      } else target.set(sign * 0.193, 0, 0.45 + FIRST_SHIFT);
      target.y = 0.089 * model.scale.y;
      pole.set(anchor ? -sign * 0.49 : sign * 0.32, 0.46, 0.88);
      foot.getWorldPosition(point);
      point.y += sink;
      point.lerp(group.localToWorld(target), weight);
      // Clear the edge before the weight transfers. Use the real pad
      // height, independent of the player's vertical scale.
      if (anchor)
        point.y +=
          BAG_TOP * MathUtils.smoothstep(weight, 0, 0.33) + 0.032 * Math.sin(Math.PI * weight);
      solveLimb(thigh, shin, foot, point, group.localToWorld(pole));
      // Keep the soles horizontal even when the knee tracks outwards.
      orientation
        .copy(bones.get("hips")!.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert();
      foot.quaternion.slerp(orientation, weight);
    }
  }

  function tagPlant({
    center,
    heading,
    weight: load,
    recovery,
  }: NonNullable<Fielding["tagPlant"]>) {
    // The hips turn over the plant, while each ankle retains its original
    // position and orientation on the dirt. Let the knees track outwards.
    const sin = Math.sin(heading),
      cos = Math.cos(heading);
    const sole = INFIELD_HEIGHT + 0.089 * model.scale.y;
    model.position.y += (1 - load) * (sole - 0.085 * model.scale.y);
    if (!load) return ground(INFIELD_HEIGHT);
    for (const leg of ["left", "right"]) {
      // Step back with the free-hand side while the glove side still
      // supports the torso. Then lift the remaining cleat off the dirt.
      const start = leg === side ? 0 : 0.46;
      const step = MathUtils.smoothstep(recovery, start, start + 0.46);
      const direction = leg === "left" ? 1 : -1;
      const thigh = bones.get(leg + "Thigh"),
        shin = bones.get(leg + "Shin");
      const foot = bones.get(leg + "Foot");
      if (!thigh || !shin || !foot) continue;
      // Each foot lands on a fixed mark behind its receiving plant.
      // Following the rising squat here drags the toe through the clay.
      const offset = direction * (0.31 - 0.105 * step);
      const back = 0.19 + 0.1 * step;
      target.set(
        center[0] + cos * offset - back * sin,
        sole,
        center[2] - sin * offset - back * cos,
      );
      foot.getWorldPosition(point).lerp(target, load);
      point.y += 0.055 * Math.sin(Math.PI * step);
      shin
        .getWorldPosition(pole)
        .lerp(group.localToWorld(target.set(direction * 0.18, 0.45, 0.53)), load);
      solveLimb(thigh, shin, foot, point, pole);
      yaw.setFromAxisAngle(vertical, heading - group.rotation.y + direction * 0.13);
      orientation
        .copy(bones.get("hips")!.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .invert()
        .multiply(yaw);
      foot.quaternion.slerp(orientation, load);
    }
    if (load < 1) ground(INFIELD_HEIGHT);
  }

  function balanceHand({ weight, recovery }: NonNullable<Fielding["tagPlant"]>) {
    const blend = weight * (1 - MathUtils.smoothstep(recovery, 0.4, 1));
    if (!hand || !palm || !blend) return;
    // A lefty has the bare arm on the runner's side. Draw it back
    // so the fingertips clear the runner's raised hands.
    if (mirror && shoulder) shoulder.rotation.x += 0.62 * blend;
    // The hand solver aims a ball socket. The empty hand instead follows
    // the forearm, with loose fingers until the fielder regains balance.
    point.copy(vertical).applyQuaternion(palm.quaternion).applyQuaternion(hand.quaternion);
    target.copy(hand.position).normalize();
    orientation.setFromUnitVectors(point, target).slerp(rest, 1 - 0.72 * blend);
    hand.quaternion.premultiply(orientation);
    for (const finger of fingers) finger.quaternion.slerp(rest, 0.7 * blend);
  }

  function follow(cue: Fielding, hands?: HandTargets) {
    if (cue.force) pivot(cue.force);
    if (cue.bag && cue.stretch) plant(cue.bag, cue.stretch);
    if (cue.tagPlant) tagPlant(cue.tagPlant);
    if (cue.flight && cue.track) {
      watchFly(cue.track, cue.flight, hands?.glove);
    } else if (neck && cue.track) {
      neck.getWorldPosition(point);
      group.worldToLocal(point);
      group.worldToLocal(target.fromArray(cue.track)).sub(point);
      const range = Math.hypot(target.x, target.z);
      // A ball overhead can cross the yaw singularity in one frame. Tip
      // the head up, easing the turn out as it passes directly above.
      const yaw = Math.atan2(target.x, Math.max(0.12, target.z));
      const pitch = -Math.atan2(target.y, range);
      neck.rotation.y += MathUtils.clamp(yaw, -1.12, 1.12) * MathUtils.smoothstep(range, 0.1, 1.5);
      neck.rotation.x += MathUtils.clamp(pitch, -0.89, 0.52);
      if (cue.sight && neck.parent) {
        // The chest dives over the front leg after release. Counter its
        // pitch and turn in parent space so the eyes follow the receiver.
        neck.parent.worldToLocal(target.fromArray(cue.track)).sub(neck.position);
        const horizontal = Math.hypot(target.x, target.z);
        const up = MathUtils.clamp(Math.atan2(target.y, horizontal), -0.8, 0.9);
        const turn = MathUtils.clamp(Math.atan2(target.x, target.z), -1.17, 1.17);
        target.set(Math.sin(turn) * Math.cos(up), Math.sin(up), Math.cos(turn) * Math.cos(up));
        orientation.setFromUnitVectors(point.set(0, 0, 1), target);
        neck.quaternion.slerp(orientation, cue.sight);
      }
    }
    if (cue.signal && chest && !hands?.throwing) {
      if (!hand || !elbow) return;
      chest.localToWorld(target.set(-sign * 0.248, 0.59, 0.08));
      chest.localToWorld(pole.set(-sign * 0.64, 0.24, 0.06));
      // Guide both joints from the current gait. Applying the raised
      // elbow pole at the first hint of a signal snaps the forearm up.
      elbow.getWorldPosition(point);
      pole.lerp(point, 1 - cue.signal);
      hand.getWorldPosition(point).lerp(target, cue.signal);
      solveArm(bones, side, point, pole);
    }
  }
  const { footwork, pivot } = baseFootwork(group, model, bones, mirror);
  const watchFly = flightGaze(group, bones);
  return { ready, follow, balanceHand, ground, squareFeet, footwork };
}
