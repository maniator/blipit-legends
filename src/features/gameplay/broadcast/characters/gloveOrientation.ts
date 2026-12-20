import { MathUtils, Matrix4, Quaternion, Vector3 } from "three";

import type { HandTargets } from "../model/types";
import { bendJoint } from "./grip";

interface Reach {
  target: Vector3;
  shoulder: Vector3;
  socket: Vector3;
  raised: number;
  upper: number;
  lower: number;
}

/** A receiver turns the web toward the flight, then closes around the
 * ball. Rebuild this pose from the play clock even on a reverse seek. */
export function gloveOrientation(scale: Vector3, leftHanded: boolean) {
  const sign = leftHanded ? -1 : 1;
  const tilt = new Quaternion();
  const aim = new Vector3();
  const fingers = new Vector3();
  const position = new Vector3();
  const pole = new Vector3();
  const identity = new Quaternion();
  const basis = new Matrix4();
  const normal = new Vector3();
  const across = new Vector3();
  const ready = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(
      new Vector3(0, 0, -sign),
      new Vector3(-sign, 1, 0).normalize(),
      new Vector3(sign, 1, 0).normalize(),
    ),
  );

  function faceBall(rotation: Quaternion, receive: NonNullable<HandTargets["receive"]>) {
    // The glove's web opens along +Z, the fingertips follow +Y. Keep
    // the thumb under a descending ball, rolling the web skyward on
    // a catch over the shoulder. Solve the wrist around the pocket.
    normal.fromArray(receive.direction).divide(scale).normalize();

    const tag = receive.style === "tag";
    const behind = normal.z < -0.45;
    if (receive.style === "reach" || tag) {
      // Keep the fingertips clear of the grass even as the shoulder drops.
      // Set a lower web for the quick turn down to a sliding runner.
      fingers.copy(aim);
      // A taller receiver reaches farther down to the same waist-high throw.
      fingers.y = tag ? MathUtils.clamp(0.52 + scale.z - scale.y, 0.36, 0.52) : 0.7;
    } else if (receive.lowPitch !== undefined) {
      // Roll the fingers down for a low pitch, keeping the web open.
      const roll = 0.32 + 1.53 * receive.lowPitch;
      fingers.set(-sign * Math.sin(roll), Math.cos(roll), 0);
    } else fingers.set(-sign * 0.58, 1.37, 0.73);
    across.crossVectors(fingers, normal);
    if (across.lengthSq() > 0.0001) {
      across.normalize();
      fingers.crossVectors(normal, across);
      // Tip the web toward the reach once it would force the wrist
      // backwards. Recheck with the actual arm lengths below.
      const angle = Math.atan2(aim.dot(normal), Math.max(-0.23, aim.dot(fingers)));
      const flex =
        receive.lowPitch !== undefined ? 0 : MathUtils.clamp(angle - 1.19, 0, tag ? 0.31 : 0.73);
      normal.applyAxisAngle(across, flex);
      fingers.crossVectors(normal, across);
      tilt.setFromRotationMatrix(basis.makeBasis(across, fingers, normal));
      // A short receive blends straight back into the set, landing
      // or tag sweep without swinging through a high ready position.
      if (receive.style === "toss" || tag || (receive.style === "reach" && !behind)) {
        rotation.slerp(tilt, receive.weight);
        return;
      }
      // A direct shortest-path slerp flips when a fly crosses behind
      // the player. Follow a quadratic path through the same open
      // glove orientation on every frame, selecting its hemisphere.
      const weight = receive.weight;
      const a = (1 - weight) ** 2;
      const b = 2 * weight * (1 - weight);
      const c = (tilt.dot(ready) < 0 ? -1 : 1) * weight * weight;
      rotation
        .set(
          a * rotation.x + b * ready.x + c * tilt.x,
          a * rotation.y + b * ready.y + c * tilt.y,
          a * rotation.z + b * ready.z + c * tilt.z,
          a * rotation.w + b * ready.w + c * tilt.w,
        )
        .normalize();
    }
  }
  return (
    rotation: Quaternion,
    receive: HandTargets["receive"],
    { target, shoulder, socket, raised, upper, lower }: Reach,
  ) => {
    if (receive) {
      aim.subVectors(target, shoulder).normalize();
      faceBall(rotation, receive);
    }
    // Test the bend before the final solve. A high target is reachable
    // with the fingers up, but on the way there this may fold the web
    // against the forearm. Ease the fingers forward about the socket.
    const delta = aim
      .subVectors(target, shoulder)
      .sub(position.copy(socket).applyQuaternion(rotation));
    pole.set(sign * 0.2, -0.3 + 0.26 * raised, -0.18);
    const forearm = delta.sub(bendJoint(upper, lower, delta, pole)).normalize();
    fingers.set(0, 1, 0).applyQuaternion(rotation);
    const angle = fingers.angleTo(forearm);
    if (angle > 1.28) {
      tilt.setFromUnitVectors(fingers, forearm).slerp(identity, 1.28 / angle);
      rotation.premultiply(tilt);
    }
  };
}
