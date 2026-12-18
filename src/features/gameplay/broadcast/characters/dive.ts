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

// A fielder drives off the throwing-side foot. Keep the knees staggered
// until the glove reaches the ball, then let the bare palm take the load.
const push: BonePose = {
  hips: [0.43, 0.06, -0.12],
  spine: [0.26, 0.08, 0],
  neck: [-0.42, -0.08, 0],
  leftThigh: [-1.48, 0, 0.22],
  leftShin: [1.57, 0, 0],
  leftFoot: [-0.08, 0, 0],
  rightThigh: [-0.46, 0, -0.13],
  rightShin: [0.79, 0, 0],
  rightFoot: [-0.49, 0, 0],
};
const spring: BonePose = {
  ...extended,
  hips: [0.84, 0.04, -0.09],
  upperChest: [0.14, 0.16, -0.05],
  neck: [-0.58, 0, 0],
  leftThigh: [-0.71, 0, 0.26],
  leftShin: [1.64, 0, 0],
  leftFoot: [-0.54, 0, 0],
  rightThigh: [-0.34, 0, -0.1],
  rightShin: [0.39, 0, 0],
  rightFoot: [-0.61, 0, 0],
};
const reach: BonePose = {
  ...extended,
  hips: [1.25, 0.03, -0.07],
  upperChest: [0.11, 0.1, -0.08],
  leftThigh: [-0.16, 0, 0.25],
  leftShin: [1.12, 0, 0],
  rightThigh: [0.07, 0, -0.14],
  rightShin: [0.36, 0, 0],
};
export function divingCatch(base: BonePose): [number, BonePose][] {
  return [
    [0, { ...base, spine: [0.19, 0, 0], neck: [-0.15, 0, 0] }],
    [0.14, push],
    [0.28, spring],
    [0.4, reach],
    [
      0.49,
      {
        ...extended,
        leftThigh: [0.09, 0, 0.19],
        leftShin: [0.78, 0, 0],
        rightThigh: [0.15, 0, -0.15],
      },
    ],
    [0.56, brace],
    [0.66, tuck],
    [0.705, transfer],
    [0.75, step],
    [0.84, drive],
    [0.93, rise],
    [1, base],
  ];
}
