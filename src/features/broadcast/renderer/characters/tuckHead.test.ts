import { REST_SKELETON, solvePose } from "@feat/broadcast/motion";
import { sampleMotion } from "@feat/broadcast/motion";
import skeletonRest from "@feat/broadcast/motion/skeletonRest.json";
import { Matrix4, Vector3 } from "three";
import { expect, it } from "vitest";

import { CharacterRig, RIG_BONES } from "./rig";

/** Where a point of the resting body is drawn when it hangs on this bone. */
const drawn = (rig: CharacterRig, bone: string, at: Vector3): Vector3 => {
  const matrix = new Matrix4().fromArray(rig.skeleton.boneMatrices!, RIG_BONES.indexOf(bone) * 16);
  return at.clone().applyMatrix4(matrix);
};

it("shrinks the head to its joint for one picture, and nothing else", () => {
  const rig = new CharacterRig();
  rig.apply(solvePose(sampleMotion("bat_stance", 0.4, { side: "R" }), REST_SKELETON));
  rig.root.updateMatrixWorld(true);
  rig.skeleton.update();
  const brim = new Vector3(0, 1.8, 0.2);
  const chest = new Vector3(0, 1.4, 0.1);
  const joint = new Vector3(...(skeletonRest.bones.head.position as [number, number, number]));
  const before = { neck: drawn(rig, "head", joint), chest: drawn(rig, "spine_03", chest) };
  const own = drawn(rig, "head", brim);

  rig.tuckHead();
  // Body and clothes are drawn one after the other and share the bones.
  rig.tuckHead();
  expect(drawn(rig, "head", brim).distanceTo(before.neck)).toBeLessThan(1e-5);
  expect(drawn(rig, "spine_03", chest).distanceTo(before.chest)).toBeLessThan(1e-9);

  rig.skeleton.update();
  expect(drawn(rig, "head", brim).distanceTo(own)).toBeLessThan(1e-9);
});
