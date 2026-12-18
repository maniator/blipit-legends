import { animationPose, type BonePose, keyframes } from "./poses";

// The glove-side leg slides under the catch. Keep the other knee bent
// so it can take the weight on recovery. The actor mirrors both limbs.
const set = animationPose("idle", 0, "fielder");
const sink: BonePose = {
  ...set,
  hips: [-0.21, 0, 0.015],
  spine: [0.33, 0.07, 0],
  neck: [-0.16, -0.05, 0],
  leftThigh: [-0.81, 0, 0.12],
  leftShin: [0.63, 0, 0],
  leftFoot: [0.15, 0, 0],
  rightThigh: [-0.93, 0, -0.16],
  rightShin: [1.66, 0, 0],
  rightFoot: [-0.52, 0, 0],
};
const extend: BonePose = {
  ...set,
  hips: [-0.69, 0, 0],
  spine: [0.49, 0.12, 0],
  upperChest: [0.24, -0.08, -0.07],
  neck: [-0.07, 0, 0.04],
  leftThigh: [-0.886, 0, 0.055],
  leftShin: [0.095, 0, 0],
  rightThigh: [-1.63, 0, -0.39],
  rightShin: [1.69, 0, 0],
  rightFoot: [0.53, 0, 0],
};
const tuck: BonePose = {
  ...extend,
  hips: [-0.35, 0.09, 0],
  spine: [0.39, 0, 0],
  leftThigh: [-1.63, 0, 0.27],
  leftShin: [1.26, 0, 0],
  leftFoot: [0.54, 0, 0],
  rightThigh: [-2.04, 0, -0.51],
  rightShin: [2.26, 0, 0],
  rightFoot: [0.07, 0, 0],
};
const brace: BonePose = {
  ...set,
  hips: [0.37, 0.06, 0],
  spine: [0.27, 0, 0],
  neck: [-0.51, 0, 0],
  leftThigh: [-1.94, 0, 0.24],
  leftShin: [1.94, 0, 0],
  leftFoot: [-0.37, 0, 0],
  rightThigh: [-2.19, 0, -0.36],
  rightShin: [2.45, 0, 0],
  rightFoot: [-0.63, 0, 0],
};

export function slidingCatch(progress: number) {
  return keyframes(
    [
      [0, set],
      [0.23, sink],
      [0.48, extend],
      [0.58, extend],
      [0.69, tuck],
      [0.78, brace],
      [1, set],
    ],
    progress,
  );
}
