import { Bone, MathUtils, Mesh, Object3D, Quaternion, Vector3 } from "three";

import { capture, DELIVERY, GATHER } from "../model/pitchMotion";
import type { HandTargets, Vec3 } from "../model/types";
import { handBasis } from "./equipment";
import { gloveOrientation } from "./gloveOrientation";
import { bendJoint, solveArm } from "./grip";

interface ContactRig {
  bones: ReadonlyMap<string, Bone>;
  leftHanded: boolean;
  pitcher: boolean;
}

interface ArmPhase {
  delivery?: number;
  fielding?: boolean;
}

/** A measured center of the ball inside the leather and one in the bare hand.
 * Offsets are authored in glove/palm axes. Both sockets inherit the skinned
 * hand, athlete proportions, grounding, stride and world heading. */
export function contactRig(model: Object3D, { bones, leftHanded, pitcher }: ContactRig) {
  const glove = model.getObjectByName("fieldingGlove");
  const palmSide = leftHanded ? "left" : "right";
  const gloveSide = leftHanded ? "right" : "left";
  const hand = bones.get(palmSide + "Hand");
  const chest = bones.get("upperChest");
  const elbow = bones.get(palmSide + "Forearm");
  const palm = new Object3D();
  palm.name = "throwingPalm";
  if (hand) {
    hand.add(palm);
    palm.quaternion.copy(handBasis(hand, palmSide));
  }
  const socket = new Vector3(0, 0.105, 0.083);
  const grip = new Vector3(0, 0.099, 0.055);
  const heel = new Vector3(0, 0.066, 0.026);
  const palmDown = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);
  const destination = new Vector3();
  const offset = new Vector3();
  const rotation = new Quaternion();
  const bend = new Vector3();
  const rollAxis = new Vector3(0, 0, 1);
  const aim = new Vector3();
  const fingers = new Vector3();
  const presentGlove = gloveOrientation(model.scale, leftHanded);
  const tilt = new Quaternion();
  const parentRotation = new Quaternion();
  const position = new Vector3();
  const arc = new Vector3();
  const inward = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), leftHanded ? 2.85 : -2.85);
  let holding: HandTargets["holding"];
  let receive: HandTargets["receive"];
  let guardWeight = 0;
  let elbowLead = 0;
  let mittLead = 0;
  let recovery = 0;

  function reach(
    target: Vec3,
    {
      mitt = false,
      roll = 0,
      scoop = 0,
      backhand = 0,
      barehand,
      throwing,
      brace = 0,
      layback = 0,
    }: {
      mitt?: boolean;
      roll?: number;
      scoop?: number;
      backhand?: number;
      barehand?: number;
      throwing?: Vec3;
      brace?: number;
      layback?: number;
    },
    delivery = 0,
  ) {
    const freeGlove = mitt && barehand !== undefined;
    const side = mitt ? gloveSide : palmSide;
    const node = mitt ? glove : palm;
    const wrist = bones.get(side + "Hand");
    const shoulder = bones.get(side + "UpperArm");
    if (!wrist || !shoulder || !node) return;
    const sign = side === "left" ? 1 : -1;
    destination.fromArray(target);
    // Turn the pitcher's glove inward at the set. The throwing hand
    // owns the ball until release, then the glove owns the return.
    let cover = 0;
    if (pitcher && throwing) {
      // During the delivery the glove follows a separate arc. Brief
      // proximity on the follow-through must not close it over the wrist.
      if (delivery > 0 && delivery < 1) {
        cover = 1 - MathUtils.smoothstep(delivery, GATHER, 0.397);
      } else {
        const gap = position.fromArray(throwing).distanceTo(destination);
        cover = 1 - MathUtils.smoothstep(gap, 0.16, 0.49);
        if (holding === "throwing") destination.lerp(position, cover);
      }
    }
    model.worldToLocal(destination);
    shoulder.localToWorld(bend.set(0, 0, 0));
    model.worldToLocal(bend);
    // Aim down the reach, retaining wrist flexion for the pocket to face
    // the approaching ball. Bias in front of the elbow to avoid twisting
    // around the vertical when the bare hand hangs at the hip.
    aim.subVectors(destination, bend);
    // During hand separation the ball crosses shoulder height. Switching
    // elbow poles there can flip the upper arm in a single frame.
    const pitch = pitcher && delivery > 0;
    // Throwing and glove arms also pass shoulder height during a relay.
    // Ease the elbow pole across the shoulder instead of flipping its height.
    const drive = pitch
      ? MathUtils.smoothstep(delivery, 0, 0.08) * (1 - MathUtils.smoothstep(delivery, 0.96, 1))
      : 0;
    const raised = MathUtils.smoothstep(aim.y, 0, 0.16 + 0.12 * drive);
    aim.x -= sign * 0.1;
    aim.y += 0.12 - 0.08 * raised;
    const cock =
      pitch && !mitt
        ? MathUtils.smoothstep(delivery, 0.374, 0.492) *
          (1 - MathUtils.smoothstep(delivery, 0.55, 0.582))
        : 0;
    aim.z = MathUtils.lerp(Math.max(0.12, aim.z + 0.1), aim.z, cock);
    rotation.setFromAxisAngle(rollAxis, sign * roll);
    fingers.set(0, 1, 0).applyQuaternion(rotation);
    tilt.setFromUnitVectors(fingers, aim.normalize());
    // Above the waist the pocket needs to face out, even though the
    // forearm is foreshortened. Relax it progressively on the follow-through.
    const faceOut = Math.min(1, Math.max(0, (aim.y + 0.65) * 1.8));
    const tuck =
      mitt && pitch
        ? MathUtils.smoothstep(delivery, 0.44, DELIVERY) *
          (1 - MathUtils.smoothstep(delivery, 0.68, 0.77))
        : 0;
    const upright = mitt ? 0.34 + (0.42 - 0.29 * tuck) * faceOut : 0.15 + 0.85 * layback;
    tilt.slerp(parentRotation.identity(), upright);
    rotation.premultiply(tilt);
    // Keep the web facing the incoming hop as the body turns upfield.
    if (backhand)
      rotation.premultiply(
        parentRotation.setFromAxisAngle(aim.set(0, 1, 0), sign * 0.26 * backhand),
      );
    // Tip the open face toward a rising roller before solving the wrist.
    // The web stays on the ball while the fingertips clear the turf.
    if (mitt && scoop) rotation.multiply(tilt.setFromAxisAngle(aim.set(1, 0, 0), -0.52 * scoop));
    if (mitt && cover) rotation.slerp(inward, cover);
    offset.copy(mitt ? socket : grip);
    if (brace) {
      // A diving fielder bears weight through the heel of the open hand.
      rotation.slerp(palmDown, brace);
      offset.lerp(heel, brace);
    }

    const guard = mitt ? 0 : guardWeight;
    if (mitt && (receive || guardWeight) && wrist.parent instanceof Bone) {
      presentGlove(rotation, receive, {
        target: destination,
        shoulder: bend,
        socket,
        raised,
        upper: wrist.parent.position.length(),
        lower: wrist.position.length(),
      });
    }
    bend.x += sign * (0.2 - guard * 0.097);
    bend.y -= MathUtils.lerp(0.3 - 0.26 * raised * (1 - drive), 0.36, guard);
    // Bring both elbows forward over the knees as the bare hand covers the web.
    bend.z -= 0.18 - 0.34 * backhand - 0.48 * scoop;
    // Lead the bare arm past the knee instead of folding it back
    // into the trouser leg as the pitcher reaches down for a bunt.
    if (mitt) bend.z += mittLead;
    else bend.z += elbowLead + 0.25 * (barehand ?? 0);
    model.localToWorld(bend);
    // Follow the turning chest through the hand break. Keep the elbow
    // low, then open the upper arm with the stride. Only blend into the
    // measured elbow when the wrist starts to lay back.
    if (pitch && !mitt && chest && delivery < 0.556) {
      const rise = MathUtils.smoothstep(delivery, 0.33, 0.504);
      const open = MathUtils.smoothstep(delivery, 0.349, 0.435);
      const rotate = MathUtils.smoothstep(delivery, 0.495, 0.54);
      shoulder.getWorldPosition(arc);
      chest
        .worldToLocal(arc)
        .add(
          position.set(
            sign * (0.135 - 0.155 * open + 0.18 * rotate),
            -0.26 + 0.247 * rise,
            0.089 + 0.189 * MathUtils.smoothstep(delivery, 0.358, 0.463),
          ),
        );
      bend.lerp(chest.localToWorld(arc), MathUtils.smoothstep(delivery, 0, 0.18));
    }
    if (pitch && !mitt && delivery > 0.488 && delivery < 0.66) {
      const blend =
        MathUtils.smoothstep(delivery, 0.488, 0.556) *
        (1 - MathUtils.smoothstep(delivery, 0.59, 0.66));
      const [x, y, z] = capture(delivery).elbow;
      shoulder.getWorldPosition(arc);
      bend.lerp(arc.add(position.set(-sign * x, y, z)), blend);
    }
    // Solve to the ball first, extending the forearm through the grip.
    // Then rotate the hand down that line and solve to the actual wrist.
    // This keeps the fingers from curling back when the hand passes the hip.
    if (elbow && (guard || (pitch && !mitt && delivery > 0.176 && delivery < 0.55))) {
      const weight =
        guard ||
        MathUtils.smoothstep(delivery, 0.176, 0.265) *
          (1 - MathUtils.smoothstep(delivery, 0.453, 0.55));
      model.worldToLocal(shoulder.getWorldPosition(arc));
      const delta = aim.subVectors(destination, arc);
      const pole = model.worldToLocal(position.copy(bend)).sub(arc);
      const joint = bendJoint(
        elbow.position.length(),
        wrist.position.length() + grip.length(),
        delta,
        pole,
      );
      const line = delta.sub(joint).normalize();
      parentRotation.setFromAxisAngle(rollAxis, (sign * Math.PI) / (guard ? 2 : -2));
      const from = fingers.copy(grip).normalize().applyQuaternion(parentRotation);
      tilt.setFromUnitVectors(from, line).multiply(parentRotation);
      rotation.slerp(tilt, weight);
    }
    if (!mitt && barehand) {
      // Turn the fingertips across the top of the rolling ball. The
      // thumb stays above the turf as the heel of the hand closes in.
      const axis = aim.set(-2, -2 * sign, sign).normalize();
      rotation.multiply(parentRotation.setFromAxisAngle(axis, 0.6 * barehand));
    }
    offset.applyQuaternion(rotation);
    destination.sub(offset);
    model.localToWorld(destination);
    // Once the ball leaves the hand, the wrist travels around the ribs.
    // A world-space target would cut through the turning torso as the
    // stride foot stays planted. Return to that target before the relay.
    const follow =
      pitcher && !mitt && !holding && chest && elbow
        ? MathUtils.smoothstep(delivery, DELIVERY, 0.611) *
          (1 - MathUtils.smoothstep(delivery, 0.91, 0.995))
        : 0;
    if (follow && chest) {
      // Carry the wrist down and out in front of the turning chest. Let
      // the elbow trail the hand until the arm clears the ribs.
      const extension = 1 - MathUtils.smoothstep(delivery, 0.568, 0.666);
      const wristWeight = extension ? MathUtils.smoothstep(delivery, DELIVERY, 0.587) : follow;
      const across = MathUtils.smoothstep(delivery, 0.63, 0.795);
      const recover = MathUtils.smoothstep(delivery, 0.795, 0.982);
      arc.set(
        sign * (0.366 + 0.168 * extension - 0.338 * across + 0.197 * recover),
        0.004 + 0.473 * extension - 0.161 * across - 0.182 * recover,
        0.472 + (0.2 - 0.5 * extension) * extension - 0.045 * across - 0.118 * recover,
      );
      destination.lerp(chest.localToWorld(arc), wristWeight);
      bend.lerp(
        chest.localToWorld(
          arc.set(
            sign * (0.466 - 0.146 * recover),
            -0.151 - 0.046 * recover,
            0.424 - 0.27 * recover,
          ),
        ),
        follow,
      );
    }
    solveArm(bones, side, destination, bend);
    const relax = mitt ? 0 : Math.max(follow, recovery);
    if ((relax || freeGlove) && wrist.parent instanceof Bone) {
      model.worldToLocal(wrist.getWorldPosition(aim));
      model.worldToLocal(wrist.parent.getWorldPosition(arc));
      aim.sub(arc).normalize();
      fingers.set(0, 1, 0).applyQuaternion(rotation);
      tilt
        .setFromUnitVectors(fingers, aim)
        .slerp(parentRotation.identity(), freeGlove ? 0.25 : 1 - relax * 0.88);
      rotation.premultiply(tilt);
    }
    // Avoid decomposing non-uniformly scaled world matrices into quaternions.
    rotation.multiply(node.quaternion.clone().invert());
    parentRotation.identity();
    for (let bone = wrist.parent; bone && bone !== model; bone = bone.parent)
      parentRotation.premultiply(bone.quaternion);
    wrist.quaternion.copy(parentRotation.invert().multiply(rotation));
  }
  return {
    apply(targets?: HandTargets, { delivery = 0, fielding = false }: ArmPhase = {}) {
      holding = targets?.holding;
      receive = targets?.receive;
      guardWeight = targets?.guard ?? 0;
      elbowLead = targets?.pop?.elbowLead ?? targets?.outfieldDrive ?? 0;
      recovery = targets?.pop?.follow ?? 0;
      mittLead = (targets?.pop?.replace ?? 0) * 0.351;
      const squeeze = targets?.squeeze ?? 0;
      if (glove instanceof Mesh && glove.morphTargetInfluences)
        glove.morphTargetInfluences[0] = squeeze;
      if (targets?.glove)
        reach(
          targets.glove,
          // A pitcher fielding a comebacker covers the open pocket with
          // the free hand. He must not turn the glove into the set position.
          {
            mitt: true,
            roll: targets.roll,
            scoop: targets.scoop,
            backhand: targets.backhand,
            barehand: targets.barehand,
            throwing: fielding ? undefined : targets.throwing,
          },
          delivery,
        );
      if (targets?.throwing)
        reach(
          targets.throwing,
          {
            scoop: targets.scoop,
            brace: targets.brace,
            layback: targets.layback,
            barehand: targets.barehand,
          },
          delivery,
        );
    },
    ballPosition(): Vec3 | undefined {
      if (holding === "glove" && glove) return glove.localToWorld(position.copy(socket)).toArray();
      if (holding === "throwing") return palm.localToWorld(position.copy(grip)).toArray();
    },
  };
}
