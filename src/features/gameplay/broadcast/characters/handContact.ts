import { Bone, Object3D, Quaternion, Vector3 } from "three";

import type { HandTargets, Vec3 } from "../model/types";
import { handBasis } from "./equipment";
import { solveArm } from "./grip";

interface ContactRig {
  bones: ReadonlyMap<string, Bone>;
  leftHanded: boolean;
}

/** A measured center of the ball inside the leather and one in the bare hand.
 * Offsets are authored in glove/palm axes. Both sockets inherit the skinned
 * hand, athlete proportions, grounding, stride and world heading. */
export function contactRig(model: Object3D, { bones, leftHanded }: ContactRig) {
  const glove = model.getObjectByName("fieldingGlove");
  const thumb = glove?.getObjectByName("thumbPad");
  const palmSide = leftHanded ? "left" : "right";
  const gloveSide = leftHanded ? "right" : "left";
  const hand = bones.get(palmSide + "Hand");
  const palm = new Object3D();
  palm.name = "throwingPalm";
  if (hand) {
    hand.add(palm);
    palm.quaternion.copy(handBasis(hand, palmSide));
  }
  const socket = new Vector3(0, 0.105, 0.083);
  const grip = new Vector3(0, 0.099, 0.055);
  const destination = new Vector3();
  const offset = new Vector3();
  const rotation = new Quaternion();
  const bend = new Vector3();
  const rollAxis = new Vector3(0, 0, 1);
  const position = new Vector3();
  let holding: HandTargets["holding"];

  function reach(target: Vec3, { mitt = false, roll = 0 }: { mitt?: boolean; roll?: number }) {
    const side = mitt ? gloveSide : palmSide;
    const node = mitt ? glove : palm;
    const wrist = bones.get(side + "Hand");
    const shoulder = bones.get(side + "UpperArm");
    if (!wrist || !shoulder || !node) return;
    const sign = side === "left" ? 1 : -1;
    rotation.setFromAxisAngle(rollAxis, sign * roll);
    offset.copy(mitt ? socket : grip).applyQuaternion(rotation);
    model.worldToLocal(destination.fromArray(target));
    destination.sub(offset);
    model.localToWorld(destination);
    const raised = destination.y > shoulder.getWorldPosition(position).y + 0.08;
    shoulder.localToWorld(bend.set(0, 0, 0));
    model.worldToLocal(bend);
    bend.x += sign * 0.3;
    bend.y -= raised ? 0.04 : 0.35;
    bend.z -= 0.1;
    solveArm(bones, side, destination, model.localToWorld(bend));
    // Avoid decomposing non-uniformly scaled world matrices into quaternions.
    rotation.multiply(node.quaternion.clone().invert());
    const parentRotation = new Quaternion();
    for (let bone = wrist.parent; bone && bone !== model; bone = bone.parent)
      parentRotation.premultiply(bone.quaternion);
    wrist.quaternion.copy(parentRotation.invert().multiply(rotation));
  }
  return {
    apply(targets?: HandTargets) {
      holding = targets?.holding;
      const squeeze = targets?.squeeze ?? 0;
      if (thumb) {
        thumb.rotation.z = (leftHanded ? 1 : -1) * squeeze * 0.42;
        thumb.rotation.x = squeeze * 0.29;
      }
      if (targets?.glove) reach(targets.glove, { mitt: true, roll: targets.roll });
      if (targets?.throwing) reach(targets.throwing, {});
    },
    ballPosition(): Vec3 | undefined {
      if (holding === "glove" && glove) return glove.localToWorld(position.copy(socket)).toArray();
      if (holding === "throwing") return palm.localToWorld(position.copy(grip)).toArray();
    },
  };
}
