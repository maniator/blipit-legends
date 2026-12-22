import { hand } from "../arms";
import { recordedTake } from "../recorded/people";
import type { ClipBuilder } from "./shared";
import { at, key, STAND } from "./shared";
import { throwArms, throwBody } from "./throwing";

/**
 * Waiting around, as real people were recorded doing it: weight wandering from leg to leg, hands
 * finding somewhere to be, looks at the surroundings, a foot moved now and then. Style picks the
 * recording, so neighbours differ.
 */
export const stand: ClipBuilder = ({ style }) => ({
  ...recordedTake("stand", Math.round(style * 16)),
  loop: true,
  markers: {},
  gripL: [[0, 0.55]],
  gripR: [[0, 0.45]],
});

/** Easy toss from a sideways start. */
export const warmupThrow: ClipBuilder = () => {
  const r = 1.0;
  const body = throwBody(0.2, r, 2);
  const glove = hand("l", [-0.14, -0.26, 0.28], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 20 });
  const ball = hand("r", [-0.1, -0.26, 0.26], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 25 });
  const arms = throwArms(0.2, r, 2, glove, ball);
  return {
    ...body,
    pelvis: [key(0, STAND.pelvis), ...body.pelvis],
    hips: [key(0, STAND.hips), ...body.hips],
    chest: [key(0, STAND.chest), ...body.chest],
    armL: [[0, glove], ...arms.armL],
    armR: [[0, ball], ...arms.armR],
    footL: [key(0, STAND.footL), [0.1, 0.18, 0.04, 0.24, -20, 8], ...body.footL],
    footR: [at(0, STAND.footR), [0.1, -0.26, 0.05, 0.07, -38, 14], ...body.footR],
  };
};
