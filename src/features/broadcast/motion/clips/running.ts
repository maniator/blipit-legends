import { hand } from "../arms";
import type { ClipBuilder } from "./shared";
import { heldReady, still, stillArm } from "./shared";
import { sprintStart } from "./sprint";

/** Runners take their lead facing the infield, so the next base is to their right (-x). */
export const LEAD = {
  pelvis: [0, 0.76, -0.12],
  hips: [-6, 34, 0],
  chest: [-4, 12, 0],
  footL: [0.42, 0, 0.1, 10, 6],
  footR: [-0.42, 0, 0.06, -28, 6],
};
export const leadArmL = hand("l", [0.08, -0.42, 0.24], { elbow: [0.8, -0.4, -0.4], turn: 50 });
export const leadArmR = hand("r", [0.1, -0.4, 0.26], { elbow: [0.8, -0.4, -0.4], turn: 50 });

export const runnerLead: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.6),
  pelvis: still(LEAD.pelvis),
  hips: still(LEAD.hips),
  chest: still(LEAD.chest),
  look: [[0, 3, 1.4, 14]],
  armL: stillArm(leadArmL),
  armR: stillArm(leadArmR),
  footL: still(LEAD.footL),
  footR: still(LEAD.footR),
  waves: [
    { on: "pelvis", at: 0, size: 0.03, cycles: 7 },
    { on: "pelvis", at: 1, size: 0.01, cycles: 14, phase: 0.1 },
  ],
});

/** Metres to the left of a runner waiting to tag up at which the middle of the bag lies. */
export const TAG_BAG = 0.56;
const TAG = {
  pelvis: [-0.06, 0.8, -0.1],
  hips: [-14, 30, 0],
  chest: [-4, 8, 0],
  // The back foot up against the bag to push off from, its heel over the edge.
  footL: [0.44, 0.07, 0.06, -20, 30],
  footR: [-0.44, 0, 0.04, -44, 8],
};
const tagArmL = hand("l", [0.1, -0.34, 0.2], { elbow: [0.7, -0.3, -0.7], turn: 20 });
const tagArmR = hand("r", [0.08, -0.36, 0.3], { elbow: [0.7, -0.4, -0.5], turn: 20 });

/** A foot on the bag, down and ready to go, for the moment a fly ball is caught. */
export const runnerTag: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.5),
  pelvis: still(TAG.pelvis),
  hips: still(TAG.hips),
  chest: still(TAG.chest),
  look: [[0, 3, 1.4, 14]],
  armL: stillArm(tagArmL),
  armR: stillArm(tagArmR),
  footL: still(TAG.footL),
  footR: still(TAG.footR),
  waves: [
    // Rocking on and off the back foot, and up and down with every look.
    { on: "pelvis", at: 0, size: 0.045, cycles: 5 },
    { on: "pelvis", at: 1, size: 0.028, cycles: 7, phase: 0.1 },
    { on: "chest", at: 1, size: 5, cycles: 4, phase: 0.3 },
    { on: "hips", at: 0, size: 4, cycles: 5, phase: 0.2 },
  ],
});

/** Off the bag the moment the ball is caught: the back foot drives and the run grows out of it. */
export const runnerTagBreak: ClipBuilder = () =>
  sprintStart({
    heading: -90,
    from: { ...TAG, armL: tagArmL, armR: tagArmR },
    delay: 0.04,
    first: "L",
    plants: [0.34, 0.58, 0.81, 1.03, 1.25, 1.47, 1.69],
    build: 0.7,
  });

/** Crossover step and drive phase of a steal. */
export const runnerBreak: ClipBuilder = () =>
  sprintStart({
    heading: -90,
    from: { ...LEAD, armL: leadArmL, armR: leadArmR },
    delay: 0.06,
    first: "L",
    plants: [0.36, 0.61, 0.85, 1.08, 1.3, 1.52, 1.74],
  });
