import { hand, joints } from "../arms";
import { SLOT, slotArmL, slotArmR } from "./catching";
import type { ClipBuilder } from "./shared";
import { key, STAND, standArmL, standArmR } from "./shared";

/**
 * Umpires' signals. Each starts from the crouch they watch a play in, with their hands on their
 * knees, and stays readable for most of a second without the arms ever locking.
 */

const rise = (end: number) => ({
  footL: [
    key(0, SLOT.footL),
    [0.3, ...SLOT.footL],
    [0.42, 0.22, 0.04, 0.16, 13, 8],
    key(0.54, STAND.footL),
  ],
  footR: [
    key(0, SLOT.footR),
    [end - 0.32, ...SLOT.footR],
    [end - 0.18, -0.23, 0.04, 0.04, -16, 10],
    key(end - 0.04, STAND.footR),
  ],
  look: [key(0, SLOT.look), [end, 0, 1.4, 16]],
});

/** Stand and point: the plain strike signal. */
export const umpireStrike: ClipBuilder = () => ({
  ...rise(1.2),
  duration: 1.2,
  loop: false,
  markers: { call: 0.5 },
  pelvis: [key(0, SLOT.pelvis), [0.45, -0.02, 0.965, -0.03], [1.2, -0.02, 0.968, -0.02]],
  hips: [key(0, SLOT.hips), [0.42, -12, 3, 0], [1.2, -8, 2, 0]],
  chest: [key(0, SLOT.chest), [0.42, -16, 0, 2], [0.55, -22, 2, 2], [1.2, -4, 2, 0]],
  armL: [
    [0, slotArmL],
    [0.45, hand("l", [0.06, -0.2, 0.3], { turn: 50, flex: 10 })],
    [1.2, standArmL],
  ],
  armR: [
    [0, slotArmR],
    [0.28, joints("r", { raise: 62, forward: 20, external: 80, bend: 118 })],
    [0.5, joints("r", { raise: 86, forward: 30, external: 40, bend: 12, turn: 50 })],
    [0.78, joints("r", { raise: 86, forward: 30, external: 40, bend: 12, turn: 50 })],
    [1.2, standArmR],
  ],
  gripR: [
    [0, 0.3],
    [0.3, 1],
    [0.8, 0.9],
    [1.2, 0.4],
  ],
});

/** Strike three: step, wind the arm and pull it back like starting a mower. */
export const umpireStrikeout: ClipBuilder = () => ({
  ...rise(1.7),
  duration: 1.7,
  loop: false,
  markers: { call: 0.72 },
  pelvis: [
    key(0, SLOT.pelvis),
    [0.36, 0, 0.95, -0.04],
    [0.72, -0.05, 0.86, -0.08],
    [1.0, -0.04, 0.88, -0.07],
    [1.6, -0.01, 0.97, -0.02],
  ],
  hips: [key(0, SLOT.hips), [0.4, 8, 6, 0], [0.72, -34, 6, 4], [1.0, -30, 5, 3], [1.65, 0, 2, 0]],
  chest: [
    key(0, SLOT.chest),
    [0.42, 16, 6, 0],
    [0.72, -36, 4, 6],
    [1.0, -30, 4, 5],
    [1.65, 0, 2, 0],
  ],
  armL: [
    [0, slotArmL],
    [0.42, hand("l", [0.1, -0.34, 0.2], { turn: 40 })],
    [0.72, joints("l", { raise: 72, forward: 34, external: 30, bend: 45, turn: 40 })],
    [1.0, joints("l", { raise: 70, forward: 34, external: 30, bend: 50, turn: 40 })],
    [1.65, standArmL],
  ],
  armR: [
    [0, slotArmR],
    [0.4, joints("r", { raise: 82, forward: 74, external: 30, bend: 10, turn: 60 })],
    [0.5, joints("r", { raise: 84, forward: 70, external: 25, bend: 14, turn: 50 })],
    [0.72, joints("r", { raise: 74, forward: -28, external: 14, bend: 118, turn: 20 })],
    [1.0, joints("r", { raise: 72, forward: -24, external: 16, bend: 116, turn: 20 })],
    [1.65, standArmR],
  ],
  gripL: [
    [0, 0.4],
    [0.7, 0.9],
    [1.6, 0.4],
  ],
  gripR: [
    [0, 0.4],
    [0.4, 1],
    [1.1, 1],
    [1.6, 0.4],
  ],
});

/** The hammer: the right fist goes up beside the ear, is driven down, and springs back. */
export const umpireOut: ClipBuilder = () => {
  const call = 0.55;
  const end = call + 1.25;
  return {
    ...rise(1.4),
    duration: end,
    loop: false,
    markers: { call },
    pelvis: [
      key(0, SLOT.pelvis),
      [0.4, 0, 0.97, -0.03],
      [call, 0, 0.9, -0.01],
      [call + 0.2, 0, 0.935, -0.02],
      [call + 0.6, 0, 0.95, -0.02],
      [end - 0.05, 0, 0.972, 0],
    ],
    hips: [
      key(0, SLOT.hips),
      [0.4, 8, 0, 0],
      [call, -10, 11, 0],
      [call + 0.2, -8, 7, 0],
      [call + 0.6, -4, 4, 0],
      [end - 0.05, 0, 2, 0],
    ],
    chest: [
      key(0, SLOT.chest),
      [0.4, 16, -6, 5],
      [call, -22, 14, -2],
      [call + 0.2, -16, 8, 0],
      [call + 0.6, -9, 5, 0],
      [end - 0.05, 0, 2, 0],
    ],
    armL: [
      [0, slotArmL],
      [0.4, hand("l", [0.12, -0.38, 0.24], { turn: 40 })],
      [call, hand("l", [0.1, -0.42, 0.12], { turn: 40 })],
      [call + 0.6, hand("l", [0.09, -0.43, 0.14], { turn: 40 })],
      [end - 0.05, standArmL],
    ],
    armR: [
      [0, slotArmR],
      [0.38, joints("r", { raise: 138, forward: 4, external: 95, bend: 62 })],
      [call, joints("r", { raise: 70, forward: 50, external: 58, bend: 84 })],
      [call + 0.16, joints("r", { raise: 88, forward: 42, external: 78, bend: 92 })],
      [call + 0.5, joints("r", { raise: 82, forward: 42, external: 72, bend: 95 })],
      [call + 0.8, joints("r", { raise: 58, forward: 40, external: 52, bend: 88 })],
      [end - 0.05, standArmR],
    ],
    gripL: [
      [0, 0.3],
      [0.4, 0.8],
      [end - 0.05, 0.4],
    ],
    gripR: [
      [0, 0.3],
      [0.3, 1],
      [call + 0.7, 1],
      [end - 0.05, 0.4],
    ],
  };
};

/** Arms cross in front and are flung out level, past the end and back, then come down. */
export const umpireSafe: ClipBuilder = () => {
  const call = 0.58;
  const end = call + 1.35;
  const spread = (raise: number, forward: number, bend: number) => ({
    raise,
    forward,
    external: 0,
    bend,
    turn: 80,
  });
  const [flung, back, eased, low] = [
    spread(86, -6, 4),
    spread(83, 14, 13),
    spread(78, 10, 16),
    spread(50, 16, 24),
  ];
  return {
    ...rise(1.5),
    duration: end,
    loop: false,
    markers: { call },
    pelvis: [
      key(0, SLOT.pelvis),
      [0.38, 0, 0.88, -0.12],
      [call, 0, 0.85, -0.12],
      [call + 0.25, 0, 0.88, -0.1],
      [call + 0.6, 0, 0.92, -0.06],
      [end - 0.05, 0, 0.972, 0],
    ],
    hips: [
      key(0, SLOT.hips),
      [0.5, 0, 16, 0],
      [call + 0.25, 0, 12, 0],
      [call + 0.6, 0, 8, 0],
      [end - 0.05, 0, 2, 0],
    ],
    chest: [
      key(0, SLOT.chest),
      [0.38, 0, 18, 0],
      [call, 0, 2, 0],
      [call + 0.2, 0, 7, 0],
      [call + 0.6, 0, 4, 0],
      [end - 0.05, 0, 2, 0],
    ],
    armL: [
      [0, slotArmL],
      [0.38, hand("l", [-0.3, -0.1, 0.3], { elbow: [0.8, -0.3, 0], turn: 70 })],
      [call, joints("l", flung)],
      [call + 0.2, joints("l", back)],
      [call + 0.55, joints("l", eased)],
      [call + 0.85, joints("l", low)],
      [end - 0.05, standArmL],
    ],
    armR: [
      [0, slotArmR],
      [0.38, hand("r", [-0.3, -0.16, 0.34], { elbow: [0.8, -0.3, 0], turn: 70 })],
      [call, joints("r", flung)],
      [call + 0.2, joints("r", back)],
      [call + 0.55, joints("r", eased)],
      [call + 0.85, joints("r", low)],
      [end - 0.05, standArmR],
    ],
    gripL: [[0, 0.15]],
    gripR: [[0, 0.15]],
  };
};

/** Dead ball: both open hands are thrown up past the head, settle beside it and come down. */
export const umpireFoul: ClipBuilder = () => {
  const call = 0.55;
  const down = call + 0.75;
  const hands = (raise: number, forward: number, bend: number) => ({
    raise,
    forward,
    external: 88,
    bend,
  });
  const [thrown, back, eased, low] = [
    hands(128, 24, 34),
    hands(114, 32, 56),
    hands(108, 34, 66),
    hands(84, 38, 82),
  ];
  return {
    ...rise(1.4),
    duration: down + 0.6,
    loop: false,
    markers: { call },
    pelvis: [
      key(0, SLOT.pelvis),
      [0.45, 0, 0.955, -0.03],
      [call + 0.08, 0, 0.978, -0.01],
      [call + 0.4, 0, 0.965, -0.02],
      [down + 0.5, 0, 0.972, 0],
    ],
    hips: [
      key(0, SLOT.hips),
      [0.45, 0, 3, 0],
      [call + 0.4, 3, 2, 0],
      [down, 6, 2, 0],
      [down + 0.5, 0, 2, 0],
    ],
    chest: [
      key(0, SLOT.chest),
      [call, 0, -6, 0],
      [call + 0.22, 2, 1, 0],
      [down, 6, 0, 1],
      [down + 0.5, 0, 2, 0],
    ],
    armL: [
      [0, slotArmL],
      [0.28, hand("l", [0.05, -0.18, 0.32], { turn: 20 })],
      [call, joints("l", thrown)],
      [call + 0.2, joints("l", back)],
      [call + 0.5, joints("l", eased)],
      [down, joints("l", low)],
      [down + 0.55, standArmL],
    ],
    armR: [
      [0, slotArmR],
      [0.28, hand("r", [0.05, -0.18, 0.32], { turn: 20 })],
      [call, joints("r", thrown)],
      [call + 0.23, joints("r", back)],
      [call + 0.54, joints("r", eased)],
      [down + 0.05, joints("r", low)],
      [down + 0.55, standArmR],
    ],
    gripL: [[0, 0.1]],
    gripR: [[0, 0.1]],
  };
};

/** Fair ball: the right arm points into the field, twice, and nothing is said. */
export const umpireFair: ClipBuilder = () => {
  const call = 0.5;
  const down = call + 1.05;
  const point = joints("r", { raise: 86, forward: 78, external: 30, bend: 8, turn: 60 });
  const held = joints("r", { raise: 81, forward: 74, external: 32, bend: 18, turn: 60 });
  const pulled = joints("r", { raise: 74, forward: 66, external: 40, bend: 62, turn: 50 });
  return {
    duration: down + 0.55,
    loop: false,
    markers: { call },
    pelvis: [key(0, STAND.pelvis), [call, 0, 0.94, 0], key(down + 0.5, STAND.pelvis)],
    hips: [key(0, STAND.hips), [call, 6, 5, 0], key(down + 0.5, STAND.hips)],
    chest: [key(0, STAND.chest), [call, 14, 5, 0], [down, 12, 4, 0], key(down + 0.5, STAND.chest)],
    look: [
      [0, 0, 1.2, 16],
      [down, 0, 1.2, 16],
    ],
    armL: [
      [0, standArmL],
      [down, standArmL],
    ],
    armR: [
      [0, standArmR],
      [0.28, pulled],
      [call, point],
      [call + 0.28, held],
      [call + 0.48, pulled],
      [call + 0.66, point],
      [down, held],
      [down + 0.5, standArmR],
    ],
    footL: [key(0, STAND.footL)],
    footR: [key(0, STAND.footR)],
    gripR: [
      [0, 0.4],
      [0.3, 0.75],
      [down, 0.75],
      [down + 0.5, 0.4],
    ],
  };
};
