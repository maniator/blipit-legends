import { type Bone, type Object3D, Quaternion, Vector3 } from "three";

/** Mix the two solved poses at one presentation instant. The second sample
 * can be a swing finish, mound recovery, or the gait entering a pickup.
 * Each actor keeps one scratch buffer, independent of frame rate and seeks. */
export function poseTransition(
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  leftHanded = false,
) {
  // The two solved wrists can be nearly opposite during a stretch.
  // A common intermediate rotation keeps the same roll direction
  // through the last stride, even when replay starts mid-reach.
  const halfway = new Quaternion(0, 0, leftHanded ? -0.6 : 0.6, 0.8);
  const joints = [...bones.values()]
    .filter((bone) =>
      /^(hips|spine|upperChest|neck|head|(left|right)(Thigh|Shin|Foot|UpperArm|Forearm|Hand|Finger.+))$/.test(
        bone.name,
      ),
    )
    .map((bone) => ({ bone, base: new Quaternion(), hand: bone.name.endsWith("Hand") }));
  const position = new Vector3();
  const wrist = new Quaternion();
  return (weight: number, sample: () => void, receiving = false) => {
    position.copy(model.position);
    for (const { bone, base } of joints) base.copy(bone.quaternion);
    sample();
    model.position.lerp(position, 1 - weight);
    for (const { bone, base, hand } of joints) {
      if (receiving && hand) {
        wrist.copy(halfway).slerp(base, 1 - weight);
        bone.quaternion.slerp(halfway, 1 - weight).slerp(wrist, 1 - weight);
      } else bone.quaternion.slerp(base, 1 - weight);
    }
  };
}
