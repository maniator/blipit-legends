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

/** Crossover step and drive phase of a steal. */
export const runnerBreak: ClipBuilder = () =>
  sprintStart({
    heading: -90,
    from: { ...LEAD, armL: leadArmL, armR: leadArmR },
    delay: 0.06,
    first: "L",
    plants: [0.36, 0.61, 0.85, 1.08, 1.3, 1.52, 1.74],
  });
