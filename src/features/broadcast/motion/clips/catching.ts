import { hand } from "../arms";
import { pin } from "../clip";
import type { ClipBuilder } from "./shared";
import { heldReady, key, still, stillArm } from "./shared";
import { throwArms, throwBody } from "./throwing";

/** Catcher faces the pitcher (+z) with the mitt on the left hand. */
export const CROUCH = {
  pelvis: [0, 0.42, -0.14],
  hips: [0, 16, 0],
  chest: [0, 10, 0],
  look: [0, 1.4, 18],
  footL: [0.31, 0, 0.13, 32, 24, 14],
  footR: [-0.31, 0, 0.1, -32, 24, 14],
};
export const mittOut = hand("l", [-0.08, -0.08, 0.46], {
  elbow: [0.75, -0.65, 0],
  turn: 15,
  flex: -38,
});
const mittDeep = hand("l", [-0.08, -0.09, 0.41], { elbow: [0.75, -0.65, 0], turn: 15, flex: -22 });
export const bareSafe = hand("r", [0.08, -0.44, -0.02], {
  elbow: [0.6, 0, -0.8],
  turn: 30,
  flex: 10,
});
export const MITT_TARGET = [0.05, 0.72, 0.62] as const;

export const catcherCrouch: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.4),
  pelvis: still(CROUCH.pelvis),
  hips: still(CROUCH.hips),
  chest: still(CROUCH.chest),
  look: still(CROUCH.look),
  armL: stillArm(mittOut),
  armR: stillArm(bareSafe),
  footL: still(CROUCH.footL),
  footR: still(CROUCH.footR),
  waves: [{ on: "chest", at: 1, size: 0.9, cycles: 3 }],
});

export const catcherReceive: ClipBuilder = () => {
  const c = 0.45;
  return {
    duration: 1.1,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.34, after: 0.5 },
    pelvis: [key(0, CROUCH.pelvis), [c, 0, 0.42, -0.13], key(1.05, CROUCH.pelvis)],
    hips: [key(0, CROUCH.hips), [c, 0, 20, 0], key(1.05, CROUCH.hips)],
    chest: [key(0, CROUCH.chest), [c, 0, 13, 0], [c + 0.08, 0, 9, 0], key(1.05, CROUCH.chest)],
    look: [key(0, CROUCH.look), [0.3, 0, 1, 6], [c, 0, 0.75, 1.2], [1.05, 0, 1.2, 10]],
    armL: [
      [0, mittOut],
      // A small relaxing dip before the mitt fires out to the ball, then it sticks the pitch.
      [0.2, hand("l", [-0.06, -0.18, 0.38], { elbow: [0.75, -0.65, 0], turn: 40, flex: -15 })],
      [c, mittOut],
      [c + 0.06, mittDeep],
      [0.85, mittDeep],
      [1.05, mittOut],
    ],
    armR: [
      [0, bareSafe],
      [0.8, bareSafe],
    ],
    footL: still(CROUCH.footL),
    footR: still(CROUCH.footR),
  };
};

/** Ball already in the mitt: up through the legs, quick transfer beside the ear, throw. */
export const catcherThrow: ClipBuilder = () => {
  const release = 0.72;
  const start = 0.17;
  const body = throwBody(start, release, 1.45);
  const ear = hand("r", [0.02, -0.06, 0.24], { elbow: [0.8, -0.5, -0.3], turn: 20, flex: 15 });
  const earL = hand("l", [-0.2, -0.08, 0.26], { elbow: [0.8, -0.5, -0.1], turn: 15, flex: 20 });
  const arms = throwArms(start, release, 1.45, earL, ear);
  return {
    ...body,
    pelvis: [key(0, CROUCH.pelvis), [0.1, -0.01, 0.56, -0.08], ...body.pelvis],
    hips: [key(0, CROUCH.hips), [0.1, -24, 30, 0], ...body.hips],
    chest: [key(0, CROUCH.chest), [0.1, -8, 16, 0], ...body.chest],
    armL: [[0, mittDeep], ...arms.armL],
    armR: [[0, bareSafe], ...arms.armR],
    footL: [
      key(0, CROUCH.footL),
      [0.04, ...CROUCH.footL],
      [0.11, 0.25, 0.05, 0.24, -5, 12],
      ...body.footL,
    ],
    footR: [
      key(0, CROUCH.footR),
      [0.03, ...CROUCH.footR],
      [0.1, -0.34, 0.03, 0.08, -48, 18],
      ...body.footR,
    ],
  };
};

/** Plate umpire's slot stance, hands near the knees, head level over the catcher. */
export const SLOT = {
  pelvis: [0, 0.72, -0.3],
  hips: [0, 34, 0],
  chest: [0, 6, 0],
  look: [0, 1.2, 16],
  footL: [0.3, 0, 0.2, 14, 0],
  footR: [-0.32, 0, 0.0, -20, 0],
};
export const slotArmL = pin("l", [0.3, 0.68, 0.2], {
  elbow: [0.9, 0, -0.3],
  turn: 60,
  flex: 20,
});
export const slotArmR = pin("r", [-0.32, 0.68, 0.06], {
  elbow: [0.9, 0, -0.3],
  turn: 60,
  flex: 20,
});

export const umpireReady: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.3),
  pelvis: still(SLOT.pelvis),
  hips: still(SLOT.hips),
  chest: still(SLOT.chest),
  look: still(SLOT.look),
  armL: stillArm(slotArmL),
  armR: stillArm(slotArmR),
  footL: still(SLOT.footL),
  footR: still(SLOT.footR),
  waves: [{ on: "chest", at: 1, size: 0.6, cycles: 3 }],
});
