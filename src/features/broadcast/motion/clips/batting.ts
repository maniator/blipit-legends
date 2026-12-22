import type { Vec3 } from "@feat/broadcast/field/geometry";

import { hand } from "../arms";
import { styled } from "../clip";
import { WALK } from "../gait";
import { RECORDED_SWINGS } from "../recorded/swing";
import type { Keys } from "../tracks";
import { DEG, smooth } from "../vec";
import type { AuthoredClip, ClipBuilder, SwingAim } from "./shared";
import { key, STAND, still, stillArm } from "./shared";
import { sprintStart } from "./sprint";

/**
 * Right-handed batter facing the plate (+z), pitcher to the left (+x). The left hand holds the
 * bottom of the bat. Ball contact is out in front of the plate.
 */
export const PITCHER = [18.2, 1.6, 0.95];
export const CONTACT_POINT = [0.38, 0.8, 0.92] as const;

/** Arms' own goals only shape the elbows while both hands are on the bat. */
export const batArmL = hand("l", [-0.3, -0.1, 0.36], { elbow: [0.35, -0.9, 0.35] });
export const batArmR = hand("r", [0.12, -0.12, 0.2], { elbow: [0.8, -1, -0.2] });

interface Stance {
  /** Front foot, metres toward the pitcher and away from the plate. */
  wide: number;
  open: number;
  /** Hip height, and how far the trunk bends over the plate, degrees. */
  hip: number;
  bend: number;
  /** Weight toward the back leg, metres. */
  back: number;
  /** Bottom hand on the bat, and the way the barrel points. */
  hands: Vec3;
  barrel: Vec3;
}

/** Ways to wait for a pitch. Knees bent, hips back, hands by the rear shoulder in all of them. */
const STANCES: readonly Stance[] = [
  // Balanced.
  { wide: 0.42, open: 0, hip: 0.82, bend: 28, back: 0.03, hands: [-0.24, 1.23, 0.33], barrel: [-0.36, 0.72, -0.56] }, // prettier-ignore
  // Deep crouch, feet wide.
  { wide: 0.46, open: 0.04, hip: 0.76, bend: 33, back: 0.02, hands: [-0.24, 1.14, 0.36], barrel: [-0.42, 0.62, -0.62] }, // prettier-ignore
  // Front foot pulled off the plate, chest showing to the pitcher.
  { wide: 0.4, open: 0.17, hip: 0.83, bend: 27, back: 0.06, hands: [-0.27, 1.25, 0.3], barrel: [-0.22, 0.82, -0.48] }, // prettier-ignore
  // Taller, hands high and the bat nearly upright.
  { wide: 0.36, open: 0.05, hip: 0.865, bend: 23, back: 0.04, hands: [-0.28, 1.36, 0.3], barrel: [-0.26, 0.9, -0.3] }, // prettier-ignore
  // Sitting on the back leg, the bat laid flat behind the head.
  { wide: 0.43, open: 0.02, hip: 0.8, bend: 27, back: 0.1, hands: [-0.31, 1.22, 0.3], barrel: [-0.6, 0.42, -0.66] }, // prettier-ignore
];

export const stance = (style: number) => {
  const { wide, open, hip, bend, back, hands, barrel } =
    STANCES[Math.round(style * 16) % STANCES.length];
  const own = ((Math.round(style * 16) * 7) % 16) / 15 - 0.5;
  return {
    pelvis: [-back, hip + own * 0.02, -0.17 - open * 0.25],
    hips: [2 + open * 75, bend, 0],
    chest: [-8, 12 + own * 4, 2],
    footL: [wide, 0, 0.09 - open, 14 + open * 130, 0],
    footR: [-0.36, 0, 0.09, -8, 2],
    bat: [hands[0], hands[1] + own * 0.03, hands[2], ...barrel],
  };
};

export const batStance: ClipBuilder = ({ style }) => {
  const s = stance(style);
  return {
    duration: 3.2,
    loop: true,
    markers: {},
    pelvis: still(s.pelvis),
    hips: still(s.hips),
    chest: still(s.chest),
    look: still(PITCHER),
    armL: stillArm(batArmL),
    armR: stillArm(batArmR),
    footL: still(s.footL),
    footR: still(s.footR),
    gripL: [[0, 1]],
    gripR: [[0, 1]],
    bat: still(s.bat),
    waves: [
      { on: "pelvis", at: 0, size: 0.022, cycles: 1 },
      { on: "pelvis", at: 1, size: 0.006, cycles: 2, phase: 0.3 },
      { on: "chest", at: 1, size: 0.8, cycles: 2, phase: 0.1 },
      { on: "chest", at: 2, size: 1.2, cycles: 1, phase: 0.55 },
      // Bat waggle: a small circle of the barrel, hands barely moving.
      { on: "bat", at: 3, size: styled(style, 0.06, 0.13), cycles: 2 },
      { on: "bat", at: 5, size: styled(style, 0.05, 0.11), cycles: 2, phase: 0.25 },
      { on: "bat", at: 1, size: 0.009, cycles: 2, phase: 0.4 },
      { on: "bat", at: 0, size: 0.01, cycles: 1, phase: 0.1 },
    ],
  };
};

const FINISH = {
  pelvis: [0.12, 0.92, -0.03],
  hips: [108, 6, -4],
  chest: [44, -14, 0],
  footL: [0.55, 0, 0.09, 58, 0],
  footR: [-0.36, 0, 0.09, 78, 60],
  bat: [0.06, 1.43, -0.34, -0.86, -0.08, 0.16],
};

/** Seconds the recorded swing takes from the hands starting to contact. */
const RECORDED_LAUNCH = 0.2;

/** Load, stride, and swing with contact at `c`; `launch` seconds before it the hands go. */
export const swing = (
  style: number,
  { c, launch, end, aim }: { c: number; launch: number; end: number; aim?: SwingAim },
): AuthoredClip => {
  const s = stance(style);
  const { pull = 0, loft = 0 } = aim ?? {};
  const go = c - launch;
  const k = launch / 0.17;
  const kick = styled((style * 5) % 1, 0.05, 0.24);
  const before = (seconds: number): number => c - seconds * k;
  const after = (seconds: number): number => c + seconds * k;
  const recorded = RECORDED_SWINGS[Math.round(style * 16) % RECORDED_SWINGS.length];
  /** The recorded trunk, from the load to the end of the follow-through, at a batter's tempo. */
  const trunk = (from: readonly number[], keys: Keys, to: readonly number[], add: Vec3): Keys => {
    const first = keys[0][0];
    const played = keys.slice(1).map(([t, yaw, pitch, roll]) => {
      const through = smooth((t + 0.1) / 0.1) * smooth(1 - (t - 0.05) / 0.2);
      return [
        t < -RECORDED_LAUNCH
          ? (go * (t - first)) / (-RECORDED_LAUNCH - first)
          : c + (t * launch) / RECORDED_LAUNCH,
        yaw + add[0] * through,
        pitch + add[1] * through,
        roll + add[2] * through,
      ];
    });
    return [key(0, from), ...played, key(end, to)];
  };
  /** The barrel gets round sooner on a pulled ball and trails on one hit the other way. */
  const barrel = (t: number, row: readonly number[], share: number): number[] => {
    const [x, y, z, dx, dy, dz] = row;
    const turn = pull * share * 14 * DEG;
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    return [t, x, y, z, dx * cos + dz * sin, dy, dz * cos - dx * sin];
  };
  const high = loft * 0.09;
  return {
    duration: end,
    loop: false,
    markers: { plant: go - 0.02, contact: c },
    reach: { marker: "contact", with: "bat", before: launch * 0.75, after: 0.12 * k },
    pelvis: [
      key(0, s.pelvis),
      [go * 0.55, -0.11, s.pelvis[1] + 0.02, -0.17],
      [go, 0.0, 0.85, -0.16],
      [before(0.07), 0.06, 0.87, -0.12],
      [c, 0.08, 0.88, -0.09],
      [after(0.12), 0.1, 0.9, -0.07],
      key(after(0.36), FINISH.pelvis),
    ],
    hips: trunk(s.hips, recorded.hips, FINISH.hips, [pull * 7, 0, 0]),
    chest: trunk(s.chest, recorded.chest, FINISH.chest, [pull * 8, loft * -4, loft * 3]),
    look: [
      [0, ...PITCHER],
      [go, ...PITCHER],
      [before(0.03), 1.0, 0.8, 0.95],
      [after(0.08), 0.6, 0.75, 0.9],
      [after(0.4), 14, 2.5 + loft * 3, 5 - pull * 9],
    ],
    armL: [
      [0, batArmL],
      [go, batArmL],
      [c, hand("l", [0, -0.3, 0.4], { elbow: [0.6, -0.7, 0.1] })],
      [after(0.25), hand("l", [0.1, 0, 0.25], { elbow: [0.35, -1, 0.35] })],
    ],
    armR: [
      [0, batArmR],
      [go, batArmR],
      [before(0.07), hand("r", [0, -0.3, 0.2], { elbow: [0.35, -0.95, 0.05] })],
      [c, hand("r", [0, -0.3, 0.4], { elbow: [0.45, -0.9, -0.1] })],
      [after(0.25), hand("r", [-0.3, 0, 0.3], { elbow: [0.3, -1, 0.2] })],
    ],
    footL: [
      key(0, s.footL),
      [go * 0.25, ...s.footL],
      [go * 0.6, 0.32, kick, 0.08, 2, 16],
      [go * 0.88, 0.51, 0.04, 0.1, 18, 8],
      [go - 0.02, 0.55, 0, 0.09, 26, 0],
      [before(0.05), 0.55, 0, 0.09, 30, 0],
      key(after(0.2), FINISH.footL),
    ],
    footR: [
      key(0, s.footR),
      [go, ...s.footR],
      [before(0.06), -0.36, 0, 0.09, 26, 30],
      [c, -0.36, 0, 0.09, 50, 46],
      key(after(0.26), FINISH.footR),
    ],
    gripL: [[0, 1]],
    gripR: [[0, 1]],
    bat: [
      key(0, s.bat),
      [go * 0.65, -0.38, 1.36, 0.34, -0.02, 0.9, -0.42],
      [go, -0.36, 1.32, 0.34, -0.12, 0.86, -0.48],
      [before(0.12), -0.29, 1.2, 0.38, -0.6, 0.6, -0.52],
      [before(0.08), -0.16, 1.09, 0.4, -0.95, 0.12, -0.22],
      [before(0.045), 0.0, 0.98, 0.44, -0.87, -0.17, 0.45],
      barrel(before(0.02), [0.13, 0.93, 0.41, -0.45, -0.2, 0.87], 0.6),
      barrel(c, [0.24, 0.91, 0.33, 0.21, -0.17, 0.96], 1),
      barrel(after(0.025), [0.3, 0.93 + high * 0.3, 0.25, 0.74, -0.11, 0.66], 0.8),
      barrel(after(0.055), [0.33, 0.99 + high * 0.6, 0.15, 0.99, 0.02, 0.05], 0.5),
      [after(0.1), 0.34, 1.1 + high, -0.06, 0.7, 0.24 + loft * 0.15, -0.66],
      [after(0.16), 0.3, 1.25 + high * 1.3, -0.25, 0.0, 0.32 + loft * 0.2, -0.94],
      [after(0.23), 0.17, 1.37 + high, -0.36, -0.68, 0.16 + loft * 0.1, -0.62],
      [after(0.33), 0.06, 1.42 + high * 0.6, -0.36, -0.82, -0.06, 0.2],
      key(end, FINISH.bat),
    ],
  };
};

export const batSwing: ClipBuilder = ({ style, aim }) =>
  swing(style, { c: 0.62, launch: 0.17, end: 1.2, aim });
/** On-deck swing: the same path at a loosening-up tempo. */
export const batPractice: ClipBuilder = ({ style }) => {
  const clip = swing(style, { c: 0.95, launch: 0.34, end: 1.85 });
  const s = stance(style);
  const back = (keys: Keys, row: readonly number[], home = 2.7): Keys => [
    ...keys.filter((k) => k[0] < 1.85),
    [1.85, ...keys[keys.length - 1].slice(1)],
    key(home, row),
  ];
  return {
    ...clip,
    duration: 2.9,
    reach: undefined,
    markers: {},
    pelvis: back(clip.pelvis, s.pelvis),
    hips: back(clip.hips, s.hips, 2.5),
    chest: back(clip.chest, s.chest, 2.5),
    armL: [...clip.armL, [1.85, clip.armL[clip.armL.length - 1][1]], [2.7, batArmL]],
    armR: [...clip.armR, [1.85, clip.armR[clip.armR.length - 1][1]], [2.7, batArmR]],
    look: back(clip.look, PITCHER),
    footL: [
      ...clip.footL,
      [2.05, ...FINISH.footL],
      [2.28, 0.48, 0.06, 0.08, 30, 12],
      key(2.5, s.footL),
    ],
    footR: back(clip.footR, s.footR),
    bat: [
      ...(clip.bat as Keys),
      [2.16, 0.22, 1.16, 0.18, 0.0, 0.8, -0.6],
      [2.42, -0.04, 1.16, 0.42, -0.05, 0.92, -0.3],
      key(2.7, s.bat),
    ],
  };
};

/** Load and stride, recognize the pitch, hold up and watch it into the mitt. */
export const batTake: ClipBuilder = ({ style }) => {
  const s = stance(style);
  const clip = swing(style, { c: 0.62, launch: 0.17, end: 1.6 });
  const until = <T extends readonly unknown[]>(keys: readonly T[]): T[] =>
    keys.filter((k) => (k[0] as number) <= 0.46);
  return {
    ...clip,
    markers: { plant: 0.43 },
    reach: undefined,
    pelvis: [...until(clip.pelvis), [0.7, 0.0, 0.85, -0.12], key(1.35, s.pelvis)],
    hips: [...until(clip.hips), [0.7, 0, 22, 2], key(1.35, s.hips)],
    chest: [...until(clip.chest), [0.7, -14, 14, 2], key(1.35, s.chest)],
    look: [
      [0, ...PITCHER],
      [0.42, ...PITCHER],
      [0.6, 1.4, 0.8, 1.1],
      [0.72, -1.2, 0.6, 1.0],
      [1.0, -1.4, 0.6, 1.0],
      [1.5, ...PITCHER],
    ],
    armL: stillArm(batArmL),
    armR: stillArm(batArmR),
    footL: [
      ...until(clip.footL),
      [0.95, 0.55, 0, 0.09, 26, 0],
      [1.12, 0.47, 0.05, 0.09, 20, 10],
      key(1.3, s.footL),
    ],
    footR: still(s.footR),
    bat: [...until(clip.bat as Keys), [0.7, -0.3, 1.31, 0.36, -0.2, 0.88, -0.4], key(1.35, s.bat)],
  };
};

export const batBunt: ClipBuilder = ({ style }) => {
  const s = stance(style);
  const c = 0.75;
  const show = [0.14, 0.84, 0.36, 0.3, 0.2, 0.9, 0.42];
  return {
    duration: 1.2,
    loop: false,
    markers: { contact: c },
    reach: { marker: "contact", with: "bat", before: 0.28, after: 0.2 },
    pelvis: [key(0, s.pelvis), [0.42, 0.04, 0.8, 0.0], [c, 0.05, 0.77, 0.02], [1.2, 0.05, 0.8, 0]],
    hips: [key(0, s.hips), [0.4, 58, 18, 0], [c, 60, 20, 2], [1.2, 58, 16, 0]],
    chest: [key(0, s.chest), [0.42, 14, 14, 4], [c, 14, 16, 6], [1.2, 12, 12, 2]],
    look: [
      [0, ...PITCHER],
      [0.5, ...PITCHER],
      [c, 1.0, 0.8, 0.95],
      [1.2, 4, 0, 2],
    ],
    armL: [
      [0, batArmL],
      [0.4, hand("l", [0.05, -0.3, 0.3], { elbow: [0.7, -0.7, -0.2] })],
    ],
    armR: [
      [0, batArmR],
      [0.4, hand("r", [0.05, -0.2, 0.4], { elbow: [0.6, -0.8, -0.2] })],
    ],
    footL: [
      key(0, s.footL),
      [0.08, ...s.footL],
      [0.22, 0.4, 0.05, 0.02, 40, 8],
      [0.36, 0.36, 0, 0.0, 62, 0],
    ],
    footR: [key(0, s.footR), [0.1, ...s.footR], [0.4, -0.36, 0, 0.09, 52, 32]],
    gripL: [[0, 1]],
    gripR: [
      [0, 1],
      [0.4, 0.75],
    ],
    bat: [
      [0, ...s.bat, 0.09],
      [0.2, -0.04, 1.14, 0.42, 0.0, 0.85, 0.3, 0.2],
      [0.42, ...show],
      [c - 0.04, ...show],
      [c + 0.08, 0.12, 0.82, 0.33, 0.28, 0.18, 0.9, 0.42],
      [1.2, 0.12, 0.86, 0.34, 0.3, 0.3, 0.88, 0.42],
    ],
  };
};

/** Out of the box: the bat falls from the lead hand as the first strides come. */
export const batDropRun: ClipBuilder = ({ side }) =>
  sprintStart({
    // First base is ahead-left of a right-hander but behind-left of a left-hander.
    heading: side === "R" ? 47 : 133,
    from: {
      pelvis: FINISH.pelvis,
      hips: FINISH.hips,
      chest: FINISH.chest,
      footL: FINISH.footL,
      footR: FINISH.footR,
      armL: hand("l", [0.1, 0, 0.25], { elbow: [0.35, -1, 0.35] }),
      armR: hand("r", [-0.3, 0, 0.3], { elbow: [0.3, -1, 0.2] }),
    },
    delay: 0.12,
    build: 0.7,
    first: "R",
    plants: [0.36, 0.65, 0.93, 1.2],
    through: [0.38, hand("l", [0.16, -0.4, 0.1], { elbow: [0.4, -0.4, -0.8], turn: 95 })],
    bat: {
      until: 0.3,
      keys: [
        key(0, FINISH.bat),
        [0.18, 0.4, 1.04, -0.26, -0.1, -0.1, -0.98],
        [0.32, 0.66, 0.84, -0.02, -0.2, -0.6, -0.75],
      ],
      hold: [
        [0, 1, 1],
        [0.08, 1, 0.9],
        [0.18, 1, 0],
        [0.26, 1, 0],
        [0.42, 0, 0],
      ],
    },
  });

/** Bat carried at its balance point beside the thigh; used on top of the walking gait. */
export const batCarry = {
  gait: WALK,
  /** The bottom hand carries it, as it does everywhere else. */
  dir: [-0.05, -0.42, 0.9] as Vec3,
  armL: hand("l", [0.1, -0.47, 0.1], { elbow: [0.5, -0.2, -1], turn: 15 }),
  stand: STAND,
};
