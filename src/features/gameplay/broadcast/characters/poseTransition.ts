import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

/** Mix the two solved poses at one presentation instant. The second sample
 * can be a swing finish, mound recovery, or the gait entering a pickup.
 * Each actor keeps one scratch buffer, independent of frame rate and seeks. */
export function poseTransition(model: Object3D, bones: ReadonlyMap<string, Bone>) {
  const joints = [...bones.values()]
    .filter((bone) =>
      /^(hips|spine|upperChest|neck|head|(left|right)(Thigh|Shin|Foot|UpperArm|Forearm|Hand|Finger.+))$/.test(
        bone.name,
      ),
    )
    .map((bone) => ({ bone, base: new Quaternion() }));
  const position = new Vector3();
  return (weight: number, sample: () => void) => {
    position.copy(model.position);
    for (const { bone, base } of joints) base.copy(bone.quaternion);
    sample();
    model.position.lerp(position, 1 - weight);
    for (const { bone, base } of joints) bone.quaternion.slerp(base, 1 - weight);
  };
}
