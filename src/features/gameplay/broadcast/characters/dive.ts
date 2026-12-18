import type { BonePose } from "./poses";

// Authored for a right-handed thrower. The actor mirrors the whole chain,
// including which knee stays down and which foot steps past the hip.
const extended: BonePose = {
  hips: [1.32, 0, 0],
  neck: [-0.47, 0, 0],
  leftUpperArm: [-1.75, -0.2, 0.45],
  rightUpperArm: [-1.45, 0.2, -0.35],
  leftForearm: [-0.12, 0, 0],
  rightForearm: [-0.3, 0, 0],
  leftThigh: [0.15, 0, 0],
  rightThigh: [0.3, 0, 0],
  leftShin: [0.35, 0, 0],
  rightShin: [0.29, 0, 0],
  leftFoot: [-0.91, 0, 0],
  rightFoot: [-0.8, 0, 0],
};

const brace: BonePose = {
  ...extended,
  hips: [1.34, 0, 0],
  upperChest: [-0.15, 0, 0],
  leftThigh: [-0.02, 0, 0.15],
  leftShin: [0.62, 0, 0],
  rightThigh: [-0.07, 0, -0.08],
  rightShin: [0.55, 0, 0],
};

const tuck: BonePose = {
  ...brace,
  hips: [1.32, 0, 0],
  upperChest: [0.12, 0, 0],
  leftThigh: [-0.79, 0, 0.5],
  leftShin: [1.41, 0, 0],
  rightThigh: [-0.52, 0, -0.08],
  rightShin: [1.03, 0, 0],
};

// Clear the grass with the lead ankle while the trailing knee bears weight.
const transfer: BonePose = {
  ...tuck,
  hips: [1.14, 0, 0],
  leftThigh: [-1.7, 0, 0.48],
  leftShin: [2.34, 0, 0],
  rightThigh: [-0.61, 0, -0.08],
  rightShin: [1.3, 0, 0],
};

const step: BonePose = {
  ...tuck,
  hips: [0.92, 0, 0],
  upperChest: [0.13, 0, 0],
  neck: [-0.68, 0, 0],
  leftThigh: [-2.17, 0, 0.21],
  leftShin: [1.94, 0, 0],
  leftFoot: [-0.69, 0, 0],
  rightThigh: [-0.67, 0, -0.08],
  rightShin: [1.58, 0, 0],
};

const drive: BonePose = {
  ...step,
  hips: [0.7, 0, 0],
  upperChest: [0.16, 0, 0],
  leftThigh: [-1.75, 0, 0.17],
  leftShin: [1.59, 0, 0],
  leftFoot: [-0.54, 0, 0],
  rightThigh: [-0.6, 0, -0.1],
  rightShin: [1.38, 0, 0],
};

const rise: BonePose = {
  ...drive,
  hips: [0.28, 0, 0],
  upperChest: [0.13, 0, 0],
  neck: [-0.39, 0, 0],
  leftThigh: [-0.88, 0, 0.1],
  leftShin: [0.92, 0, 0],
  leftFoot: [-0.32, 0, 0],
  rightThigh: [-0.35, 0, -0.09],
  rightShin: [1, 0, 0],
  rightFoot: [-0.57, 0, 0],
};

// Reuse the prone support chain for a runner's headfirst arrival.
export const prone = { extended, brace, tuck, transfer, step, drive, rise };
export function divingCatch(base: BonePose): [number, BonePose][] {
  return [
    [0, base],
    [0.48, extended],
    [0.56, brace],
    [0.66, tuck],
    [0.705, transfer],
    [0.75, step],
    [0.84, drive],
    [0.93, rise],
    [1, base],
  ];
}
