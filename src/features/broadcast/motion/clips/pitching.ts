import { hand, joints } from "../arms";
import { styled } from "../clip";
import type { AuthoredClip, ClipBuilder } from "./shared";
import {
  at,
  heldReady,
  key,
  READY,
  readyArmL,
  readyArmR,
  STAND,
  standArmL,
  standArmR,
  still,
  stillArm,
} from "./shared";

/**
 * Right-handed delivery, origin on the rubber, home plate along +z. The body is sideways in the
 * set position, so its yaw is about -90 degrees (chest toward third base).
 */
export const HOME_LOOK = [0, 0.8, 18.4];
export const SET = {
  pelvis: [-0.02, 0.965, 0.19],
  hips: [-88, 4, 0],
  chest: [-2, 7, 0],
  footL: [-0.1, 0, 0.42, -80, 0],
  footR: [-0.1, 0, 0.0, -90, 0],
};
export const setArmL = hand("l", [-0.13, -0.24, 0.3], {
  elbow: [0.75, -0.65, 0],
  turn: 10,
  flex: 20,
});
export const setArmR = hand("r", [-0.09, -0.25, 0.27], {
  elbow: [0.75, -0.65, 0],
  turn: 10,
  flex: 25,
});

export const pitchSet: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.25),
  pelvis: still(SET.pelvis),
  hips: still(SET.hips),
  chest: still(SET.chest),
  look: still(HOME_LOOK),
  armL: stillArm(setArmL),
  armR: stillArm(setArmR),
  footL: still(SET.footL),
  footR: still(SET.footR),
  gripL: [[0, 0.5]],
  gripR: [[0, 0.7]],
  waves: [{ on: "chest", at: 1, size: 0.8, cycles: 3 }],
});

interface Tempo {
  /** Front foot starts up, knee at the top, front foot lands, ball leaves the hand, end. */
  lift: number;
  top: number;
  plant: number;
  release: number;
  end: number;
  /** Height of the lifted foot. */
  kick: number;
  rocker: boolean;
}

/** Stride to follow-through is the same body action from the windup and the stretch. */
const delivery = (tempo: Tempo, style: number): AuthoredClip => {
  const { lift, top, plant: p, release: r, end, kick, rocker } = tempo;
  // Three-quarter to high arm slot.
  const slot = styled(style, -7, 9);
  const land = r + 0.36;
  const stride = styled(style, 1.4, 1.5);
  const side = [-0.08, 0.02, 0.3, -62, 0];
  const start = rocker ? side : SET.footL;
  return {
    duration: end,
    loop: false,
    markers: { plant: p, release: r },
    exit: { x: 0, z: 1.55, yaw: 0 },
    pelvis: [
      key(0, SET.pelvis),
      [lift, rocker ? 0.0 : -0.02, 0.965, rocker ? 0.16 : 0.12],
      [top, -0.02, 0.965, 0.08],
      [p - 0.3, -0.04, 0.9, 0.27],
      [p - 0.14, -0.04, 0.83, 0.53],
      [p, -0.03, 0.79, 0.77],
      [r - 0.04, 0.0, 0.81, 0.97],
      [r, 0.01, 0.825, 1.03],
      [r + 0.14, 0.05, 0.85, 1.19],
      [land, -0.04, 0.84, 1.36],
      at(end, READY.pelvis, 0, 1.55),
    ],
    hips: [
      key(0, SET.hips),
      [lift, rocker ? -82 : -90, 3, 0],
      [top, -106, -5, 3],
      [p - 0.3, -101, 0, 6],
      [p - 0.14, -84, 4, 4],
      [p, -46, 6, 0],
      [r - 0.075, -14, 10, -3],
      [r - 0.035, 0, 15, -5],
      [r, 9, 21, -6],
      [r + 0.14, 30, 40, -8],
      [land, 12, 34, -2],
      key(end, READY.hips),
    ],
    chest: [
      key(0, SET.chest),
      [lift, -2, 5, 0],
      [top, -10, 14, 0],
      [p - 0.3, -10, 10, 4],
      [p - 0.14, -22, 4, 2],
      [p, -52, -2, 0],
      [r - 0.075, -40, -9, -8 - slot * 0.6],
      [r - 0.035, -12, -4, -14 - slot],
      [r, 9, 12, -17 - slot],
      [r + 0.06, 22, 26, -14 - slot],
      [r + 0.16, 30, 32, -8],
      [land, 14, 22, -2],
      key(end, READY.chest),
    ],
    look: [
      [0, ...HOME_LOOK],
      [end, ...HOME_LOOK],
    ],
    armL: [
      [0, setArmL],
      [top, hand("l", [-0.12, -0.18, 0.31], { elbow: [0.75, -0.65, 0], turn: 10, flex: 20 })],
      [p - 0.3, joints("l", { raise: 42, forward: 45, external: 25, bend: 75, turn: 20 })],
      [p - 0.14, joints("l", { raise: 74, forward: 22, external: 10, bend: 40, turn: 45 })],
      [p, joints("l", { raise: 84, forward: 14, external: 8, bend: 32, turn: 60 })],
      [r - 0.08, joints("l", { raise: 66, forward: 24, external: 35, bend: 82, turn: 10 })],
      [r, joints("l", { raise: 34, forward: 6, external: 48, bend: 122, turn: -10 })],
      [r + 0.16, joints("l", { raise: 38, forward: 0, external: 42, bend: 108 })],
      [land, joints("l", { raise: 40, forward: 40, external: 25, bend: 80 })],
      [end, readyArmL],
    ],
    armR: [
      [0, setArmR],
      [top, hand("r", [-0.08, -0.19, 0.28], { elbow: [0.75, -0.65, 0], turn: 10, flex: 25 })],
      [p - 0.3, joints("r", { raise: 28, forward: 30, external: 10, bend: 48, turn: 40 })],
      [p - 0.19, joints("r", { raise: 42, forward: -28, external: -8, bend: 30, turn: 55 })],
      [p - 0.1, joints("r", { raise: 70, forward: -28, external: 12, bend: 52, turn: 60 })],
      [p, joints("r", { raise: 88, forward: -24, external: 66, bend: 86, turn: 35, flex: -10 })],
      [
        r - 0.08,
        joints("r", { raise: 92, forward: -12, external: 128, bend: 98, turn: 10, flex: -25 }),
      ],
      [
        r - 0.035,
        joints("r", { raise: 94, forward: 4, external: 168, bend: 84, turn: 0, flex: -35 }),
      ],
      [
        r - 0.016,
        joints("r", { raise: 95, forward: 8, external: 146, bend: 54, turn: 0, flex: -18 }),
      ],
      [r, joints("r", { raise: 95, forward: 12, external: 116, bend: 26, turn: 8, flex: 6 })],
      [
        r + 0.028,
        joints("r", { raise: 92, forward: 24, external: 84, bend: 14, turn: 45, flex: 36 }),
      ],
      [
        r + 0.08,
        joints("r", { raise: 72, forward: 62, external: 50, bend: 16, turn: 72, flex: 40 }),
      ],
      [
        r + 0.17,
        joints("r", { raise: 50, forward: 104, external: 10, bend: 26, turn: 70, flex: 25 }),
      ],
      [land, joints("r", { raise: 40, forward: 84, external: 10, bend: 45, turn: 30, flex: 10 })],
      [end, readyArmR],
    ],
    footL: [
      key(0, SET.footL),
      ...(rocker ? [key(0.06, SET.footL), key(0.32, side)] : []),
      key(lift, start),
      [(lift + top) / 2, -0.26, kick * 0.62, 0.24, -88, 26],
      [top, -0.4, kick, 0.1, -100, 22, -6],
      [top + 0.08, -0.4, kick * 0.98, 0.13, -100, 20, -6],
      [p - 0.3, -0.3, kick * 0.55, 0.5, -96, 6],
      [p - 0.15, -0.18, 0.17, 1.0, -74, -6],
      [p - 0.05, -0.1, 0.06, stride - 0.1, -30, -10],
      [p, -0.08, 0, stride, -12, 0],
      [land + 0.02, -0.08, 0, stride, -12, 0],
      [land + 0.14, 0.1, 0.07, stride + 0.12, 5, 14],
      at(land + 0.28, READY.footL, 0, 1.55),
      at(end, READY.footL, 0, 1.55),
    ],
    footR: [
      key(0, SET.footR),
      [p - 0.3, -0.1, 0, 0, -90, 0],
      [p - 0.12, -0.1, 0, 0, -82, 26],
      [p, -0.1, 0, 0.05, -62, 54],
      [r - 0.03, -0.12, 0.01, 0.35, -42, 66],
      [r, -0.13, 0.05, 0.46, -36, 70],
      [r + 0.1, -0.24, 0.3, 0.7, -18, 82],
      [r + 0.22, -0.42, 0.34, 1.1, -6, 46],
      [land - 0.05, -0.4, 0.07, 1.54, -10, 4],
      at(land, READY.footR, 0, 1.55),
      at(end, READY.footR, 0, 1.55),
    ],
    gripL: [
      [0, 0.5],
      [end, 0.4],
    ],
    gripR: [
      [0, 0.7],
      [r - 0.01, 0.7],
      [r + 0.02, 0.2],
      [end, 0.35],
    ],
  };
};

export const pitchWindup: ClipBuilder = ({ style }) =>
  delivery(
    {
      lift: 0.45,
      top: 0.92,
      plant: 1.5,
      release: 1.65,
      end: 2.55,
      kick: styled(style, 0.46, 0.64),
      rocker: true,
    },
    style,
  );

/** With runners on: a shorter, lower leg lift; about 1.3 s from first move to the plate. */
export const pitchStretch: ClipBuilder = ({ style }) =>
  delivery(
    {
      lift: 0.06,
      top: 0.34,
      plant: 0.8,
      release: 0.95,
      end: 1.85,
      kick: styled(style, 0.26, 0.4),
      rocker: false,
    },
    style,
  );

/** From the fielding position back to standing tall. */
export const pitchRecover: ClipBuilder = () => ({
  duration: 1.3,
  loop: false,
  markers: {},
  pelvis: [key(0, READY.pelvis), key(0.25, READY.pelvis), key(1.05, STAND.pelvis)],
  hips: [key(0, READY.hips), key(0.25, READY.hips), key(1.05, STAND.hips)],
  chest: [key(0, READY.chest), key(0.3, READY.chest), key(1.15, STAND.chest)],
  look: [
    [0, 0, 1, 18],
    [1.3, 0, 1.5, 15],
  ],
  armL: [
    [0, readyArmL],
    [0.3, readyArmL],
    [1.2, standArmL],
  ],
  armR: [
    [0, readyArmR],
    [0.3, readyArmR],
    [1.1, standArmR],
  ],
  footL: [
    key(0, READY.footL),
    key(0.35, READY.footL),
    [0.52, 0.26, 0.05, 0.12, 14, 12],
    key(0.7, STAND.footL),
  ],
  footR: [
    key(0, READY.footR),
    key(0.7, READY.footR),
    [0.86, -0.26, 0.05, 0.07, -15, 12],
    key(1.04, STAND.footR),
  ],
});
