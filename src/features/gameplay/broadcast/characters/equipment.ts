import { Matrix4, Object3D, Quaternion, type Texture, Vector3 } from "three";

import { baseballBat } from "./bat";
import { catcherGear } from "./catcherGear";
import { headwear } from "./headwear";
import { fieldingGlove } from "./mitt";
import { plateBrush } from "./routines/brush";
import { trainingSleeve } from "./routines/training";
import type { CharacterOptions } from "./types";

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

export function addEquipment(
  actor: Object3D,
  options: CharacterOptions,
  getBatMap: () => Texture,
): Object3D[] {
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
    const bat = baseballBat(getBatMap());
    bat.add(trainingSleeve());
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
  if (options.role === "umpire") {
    const brush = plateBrush();
    actor.parent?.add(brush);
    added.push(brush);
  }
  return added;
}
