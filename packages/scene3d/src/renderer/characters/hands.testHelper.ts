import { type Bone, Matrix4, type Object3D, Vector3 } from "three";

import type { PartGeometry } from "./assets";
import { mainBone } from "./bodyCheck.testHelper";
import { type CharacterRig, MIRRORED_BONES, RIG_BONES } from "./rig";

/** The bat that a character has in hand. */
export const batOf = (root: Object3D): Object3D => {
  let bat: Object3D | null = null;
  root.traverse((o) => {
    if ((o as Bone).isBone && /^hand_[lr]$/.test(o.name))
      bat = o.children.find((c) => "isMesh" in c && c.visible) ?? bat;
  });
  return bat!;
};

export const FINGERS = ["thumb", "index", "middle", "ring", "pinky"] as const;
export type Finger = (typeof FINGERS)[number];

/** The skin of every finger as it is drawn, or only that past each one's last joint. Hands are modelled once, as a left one. */
export const fingersOf = (
  hand: PartGeometry,
  rig: CharacterRig,
  side: "l" | "r",
  tips = false,
): Record<Finger, Vector3[]> => {
  rig.root.updateMatrixWorld(true);
  const moves = RIG_BONES.map((name, i) =>
    new Matrix4().multiplyMatrices(rig.bone(name).matrixWorld, rig.skeleton.boneInverses[i]),
  );
  const out = Object.fromEntries(FINGERS.map((name) => [name, [] as Vector3[]]));
  const [from, moved] = [new Vector3(), new Vector3()];
  for (let i = 0; i < hand.count; i++) {
    const [finger, joint] = mainBone(hand, i).split("_");
    if (!(finger in out) || (tips && joint !== "3")) continue;
    from.fromArray(hand.position, i * 3);
    if (side === "r") from.x *= -1;
    const at = new Vector3();
    let total = 0;
    for (let k = 0; k < 4; k++) {
      const weight = hand.skinWeight[i * 4 + k];
      const bone = hand.skinIndex[i * 4 + k];
      total += weight;
      moved.copy(from).applyMatrix4(moves[side === "r" ? MIRRORED_BONES[bone] : bone]);
      at.addScaledVector(moved, weight);
    }
    out[finger].push(at.divideScalar(total));
  }
  return out as Record<Finger, Vector3[]>;
};
