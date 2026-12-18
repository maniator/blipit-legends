import {
  LatheGeometry,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Vector2,
  Vector3,
} from "three";

import { catcherGear } from "./catcherGear";
import { headwear } from "./headwear";
import { fieldingGlove } from "./mitt";
import type { CharacterOptions } from "./types";

function baseballBat() {
  // Profile: flared knob, taped grip, tapered ash handle, rounded barrel.
  const points = [
    [0, 0],
    [0.027, 0],
    [0.027, 0.011],
    [0.015, 0.025],
    [0.014, 0.19],
    [0.017, 0.3],
    [0.024, 0.48],
    [0.031, 0.6],
    [0.033, 0.72],
    [0.031, 0.81],
    [0.02, 0.835],
    [0, 0.837],
  ];
  const bat = new Mesh(
    new LatheGeometry(
      points.map(([r, y]) => new Vector2(r, y)),
      24,
    ),
    new MeshStandardMaterial({ color: 0x9e7246, roughness: 0.43 }),
  );
  bat.name = "baseballBat";
  bat.position.set(0, -0.06, 0.025);
  bat.rotation.x = 0.17;
  return bat;
}

/** +Y follows the fingers and +Z points out through the palm. */
export function handBasis(hand: Object3D, side: string) {
  const long = new Vector3();
  for (let digit = 2; digit <= 5; digit++) {
    const finger = hand.getObjectByName(side + "Finger" + digit + "_1");
    if (finger) long.add(finger.position);
  }
  long.normalize();
  const index = hand.getObjectByName(side + "Finger2_1");
  const little = hand.getObjectByName(side + "Finger5_1");
  if (index && little) {
    const across = index.position.clone().sub(little.position);
    across.addScaledVector(long, -across.dot(long)).normalize();
    const normal = long
      .clone()
      .cross(across)
      .multiplyScalar(side === "left" ? 1 : -1);
    return new Quaternion().setFromRotationMatrix(
      new Matrix4().makeBasis(long.clone().cross(normal), long, normal),
    );
  }
  return new Quaternion();
}

export function addEquipment(actor: Object3D, options: CharacterOptions): Object3D[] {
  const added: Object3D[] = [];
  const head = actor.getObjectByName("head");
  if (head) {
    const cap = headwear(options);
    head.add(cap);
    added.push(cap);
  }
  const hand = options.handedness === "L" ? "left" : "right";
  const other = hand === "left" ? "right" : "left";
  if (options.role === "batter") {
    const bat = baseballBat();
    // The unscaled actor frame owns the bat. Both wrists grip this rigid
    // handle, so a player's body proportions cannot distort the barrel.
    actor.parent?.add(bat);
    added.push(bat);
  } else if (["fielder", "pitcher", "catcher"].includes(options.role)) {
    const gloveHand = actor.getObjectByName(other + "Hand");
    if (gloveHand) {
      const glove = fieldingGlove(other, options.role === "catcher");
      glove.quaternion.copy(handBasis(gloveHand, other));
      gloveHand.add(glove);
      added.push(glove);
    }
  }
  if (options.role === "catcher" || options.role === "umpire") {
    added.push(...catcherGear(actor, options.role === "umpire"));
  }
  return added;
}
