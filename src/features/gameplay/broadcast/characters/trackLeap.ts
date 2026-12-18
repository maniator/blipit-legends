import { animationPose, type BonePose, keyframes } from "./poses";

const set = animationPose("idle", 0, "fielder");
const load: BonePose = {
  ...set,
  hips: [0.24, 0.07, 0],
  spine: [0.19, 0, 0],
  neck: [-0.45, -0.06, 0],
  leftThigh: [-1.15, 0, 0.15],
  leftShin: [1.18, 0, 0],
  leftFoot: [-0.27, 0, 0],
  rightThigh: [-0.67, 0, -0.14],
  rightShin: [1.3, 0, 0],
  rightFoot: [-0.59, 0, 0],
};
const drive: BonePose = {
  ...set,
  hips: [0.07, 0.05, 0.04],
  upperChest: [-0.14, 0.09, -0.08],
  neck: [-0.14, 0, 0],
  leftThigh: [-1.26, 0, 0.2],
  leftShin: [1.23, 0, 0],
  leftFoot: [0.16, 0, 0],
  rightThigh: [0.09, 0, -0.06],
  rightShin: [0.21, 0, 0],
  rightFoot: [0.34, 0, 0],
};
const high: BonePose = {
  ...drive,
  hips: [-0.05, 0.08, 0.08],
  upperChest: [-0.09, 0.23, -0.22],
  leftThigh: [-1.03, 0, 0.16],
  leftShin: [1.31, 0, 0],
  rightThigh: [0.14, 0, -0.12],
  rightShin: [0.26, 0, 0],
  rightFoot: [0.36, 0, 0],
};
const absorb: BonePose = {
  ...load,
  hips: [0.31, 0.12, 0.045],
  leftThigh: [-1.28, 0, 0.23],
  leftShin: [1.46, 0, 0],
  leftFoot: [-0.49, 0, 0],
  rightThigh: [-0.93, 0, -0.21],
  rightShin: [1.57, 0, 0],
  rightFoot: [-0.92, 0, 0],
};

/** Single-leg takeoff, knee drive, reach, then absorb through both legs.
 * The hand targets and vertical displacement share the leap's phase. */
export function trackLeap(phase: number) {
  return keyframes(
    [
      [0, set],
      [0.15, load],
      [0.26, drive],
      [0.47, high],
      [0.55, high],
      [0.72, { ...drive, leftThigh: [-0.53, 0, 0.13], leftShin: [0.69, 0, 0] }],
      [0.85, absorb],
      [1, set],
    ],
    phase,
  );
}
