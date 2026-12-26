import { hand } from "../arms";
import { recordedTake } from "../recorded/people";
import type { Keys } from "../tracks";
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

/** How much of the stride of a real throw an easy one has. */
const EASY_STRIDE = 0.5;
/** The same way over the ground with shorter steps, measured from where standing has them. */
const shorter = (keys: Keys, [homeX, , homeZ]: readonly number[]): Keys =>
  keys.map(([t, x, y, z, ...turns]) => [
    t,
    homeX + (x - homeX) * EASY_STRIDE,
    y,
    homeZ + (z - homeZ) * EASY_STRIDE,
    ...turns,
  ]);

/** Easy toss from a sideways start. */
export const warmupThrow: ClipBuilder = () => {
  const r = 1.0;
  const body = throwBody(0.2, r, 2);
  const glove = hand("l", [-0.14, -0.26, 0.28], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 20 });
  const ball = hand("r", [-0.1, -0.26, 0.26], { elbow: [0.7, -0.7, -0.1], turn: 15, flex: 25 });
  const arms = throwArms(0.2, r, 2, glove, ball);
  return {
    ...body,
    exit: body.exit && {
      ...body.exit,
      x: body.exit.x * EASY_STRIDE,
      z: body.exit.z * EASY_STRIDE,
    },
    pelvis: [key(0, STAND.pelvis), ...shorter(body.pelvis, STAND.pelvis)],
    hips: [key(0, STAND.hips), ...body.hips],
    chest: [key(0, STAND.chest), ...body.chest],
    armL: [[0, glove], ...arms.armL],
    armR: [[0, ball], ...arms.armR],
    footL: [
      key(0, STAND.footL),
      [0.1, 0.18, 0.04, 0.24, -20, 8],
      ...shorter(body.footL, STAND.footL),
    ],
    footR: [
      at(0, STAND.footR),
      [0.1, -0.26, 0.05, 0.07, -38, 14],
      ...shorter(body.footR, STAND.footR),
    ],
  };
};
