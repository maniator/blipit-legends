import { hand } from "../arms";
import { pin } from "../clip";
import { recordedTake } from "../recorded/people";
import type { ClipBuilder } from "./shared";
import { at, idleWaves, key, STAND, still, stillArm } from "./shared";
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

/** Dugout bench with its seat 0.45 m up; forearms on the thighs or leaning back, by style. */
export const sitBench: ClipBuilder = ({ style }) => {
  const forward = style < 0.6;
  const spread = 0.17 + style * 0.08;
  return {
    duration: 5,
    loop: true,
    markers: {},
    pelvis: still([0, 0.55, -0.32]),
    hips: still([(style - 0.5) * 10, forward ? 14 : -10, 0]),
    chest: still([0, forward ? 26 : 8, 0]),
    look: still([(style - 0.5) * 6, 1, 14]),
    armL: stillArm(
      pin("l", forward ? [0.09, 0.56, 0.24] : [0.2, 0.6, 0.02], {
        elbow: [0.9, -0.3, -0.3],
        turn: 40,
        flex: 10,
      }),
    ),
    armR: stillArm(
      pin("r", forward ? [-0.07, 0.56, 0.23] : [-0.2, 0.6, 0.04], {
        elbow: [0.9, -0.3, -0.3],
        turn: 40,
        flex: 10,
      }),
    ),
    footL: still([spread, 0, 0.3, 14, 0]),
    footR: still([-spread, 0, 0.24 - style * 0.12, -14, style * 24]),
    waves: idleWaves(0.7, style),
    sway: { take: Math.round(style * 16), size: 0.6 },
  };
};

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
