import { hand } from "../arms";
import { pin } from "../clip";
import { rise as eased } from "../recorded/fielding";
import type { Keys } from "../tracks";
import type { AuthoredClip, ClipBuilder } from "./shared";
import { heldReady, key, still, stillArm } from "./shared";
import { throwArms, throwBody } from "./throwing";

/**
 * Catcher faces the pitcher (+z) with the mitt on the left hand. The receiving stance: feet wider
 * than the shoulders and turned out, weight on the balls of the feet, thighs level, the knees
 * outside the arms, the back leaning over them, the mitt well out in front.
 */
export const CROUCH = {
  pelvis: [0, 0.43, -0.3],
  hips: [0, 26, 0],
  chest: [0, 20, 0],
  look: [0, 1.2, 18],
  footL: [0.42, 0, 0.1, 34, 9, 5],
  footR: [-0.42, 0, 0.02, -36, 9, 9],
};
/** Pocket open to the pitcher, fingers up, elbow bent and clear of the knee. */
export const mittOut = pin("l", [0.06, 0.62, 0.52], {
  elbow: [0.7, -0.7, 0],
  turn: 78,
  flex: -64,
});
const mittDeep = pin("l", [0.05, 0.6, 0.45], { elbow: [0.7, -0.7, 0], turn: 76, flex: -56 });
/** Loosely closed beside the right shin, out of the way of a foul tip. */
export const bareSafe = pin("r", [-0.4, 0.34, -0.12], {
  elbow: [0.7, 0.1, -0.7],
  turn: 10,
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

/** At the knees the elbow comes up and the fingers point across, or the pocket would face the dirt. */
const across = pin("l", [0.06, 0.6, 0.5], { elbow: [0.9, 0.2, -0.3], turn: 88, flex: -28 });
/** At the shins and below it is caught from underneath: fingers down, the pocket forward and up. */
const scoop = pin("l", [0.06, 0.4, 0.5], { elbow: [0.5, -0.6, -0.6], turn: -90, flex: -54 });

export const catcherReceive: ClipBuilder = ({ level = "chest" }) => {
  const c = 0.45;
  const { caught, deep } = {
    chest: { caught: mittOut, deep: mittDeep },
    knees: { caught: across, deep: across },
    shins: { caught: scoop, deep: scoop },
  }[level];
  return {
    duration: 1.1,
    loop: false,
    markers: { catch: c },
    reach: { marker: "catch", with: "glove", before: 0.34, after: 0.5 },
    pelvis: [key(0, CROUCH.pelvis), [c, 0, 0.42, -0.28], key(1.05, CROUCH.pelvis)],
    hips: [key(0, CROUCH.hips), [c, 0, 28, 0], key(1.05, CROUCH.hips)],
    chest: [key(0, CROUCH.chest), [c, 0, 23, 0], [c + 0.08, 0, 18, 0], key(1.05, CROUCH.chest)],
    look: [key(0, CROUCH.look), [0.3, 0, 1, 6], [c, 0, 0.75, 1.2], [1.05, 0, 1.2, 10]],
    armL: [
      [0, mittOut],
      // A small relaxing dip before the mitt fires out to the ball, then it sticks the pitch.
      [0.2, pin("l", [0.08, 0.5, 0.46], { elbow: [0.7, -0.7, 0], turn: 72, flex: -26 })],
      [c, caught],
      [c + 0.06, deep],
      [0.85, deep],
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

/** Metres a catcher steps away from a batter who is in the way of the throwing arm. */
const CLEAR = 0.45;
const aside = (keys: Keys, from: number, to: number): Keys =>
  keys.map(([t, x, ...rest]) => [t, x + CLEAR * eased(t, from, to), ...rest]);

/** Up and throwing past the batter: each foot goes over while it is in the air anyway. */
const steppingClear = (clip: AuthoredClip): AuthoredClip => ({
  ...clip,
  pelvis: aside(clip.pelvis, 0.06, 0.46),
  footL: aside(clip.footL, 0.2, 0.4),
  footR: aside(clip.footR, 0.05, 0.23),
  exit: clip.exit && { ...clip.exit, x: clip.exit.x + CLEAR },
});

export const catcherThrow: ClipBuilder = ({ clear }) =>
  clear ? steppingClear(upAndThrow()) : upAndThrow();

/**
 * Ball already in the mitt: up through the legs, the back foot turning under first, quick transfer beside the ear, throw.
 */
const upAndThrow = (): AuthoredClip => {
  const release = 0.97;
  const start = 0.42;
  const end = 1.8;
  const body = throwBody(start, release, end);
  const ear = hand("r", [0.02, -0.06, 0.24], { elbow: [0.8, -0.5, -0.3], turn: 20, flex: 15 });
  const earL = hand("l", [-0.2, -0.08, 0.26], { elbow: [0.8, -0.5, -0.1], turn: 15, flex: 20 });
  const arms = throwArms(start, release, end, earL, ear);
  return {
    ...body,
    pelvis: [key(0, CROUCH.pelvis), [0.2, -0.02, 0.6, -0.17], ...body.pelvis],
    hips: [key(0, CROUCH.hips), [0.2, -26, 28, 0], ...body.hips],
    chest: [key(0, CROUCH.chest), [0.2, -8, 20, 0], ...body.chest],
    armL: [[0, mittDeep], ...arms.armL],
    armR: [[0, bareSafe], ...arms.armR],
    footL: [
      key(0, CROUCH.footL),
      [0.2, ...CROUCH.footL],
      [0.3, 0.32, 0.05, 0.22, -8, 12],
      ...body.footL,
    ],
    footR: [
      key(0, CROUCH.footR),
      [0.05, ...CROUCH.footR],
      [0.14, -0.39, 0.05, 0.04, -50, 16],
      [0.23, -0.36, 0, 0.06, -62, 9],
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
