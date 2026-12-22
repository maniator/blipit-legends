import type { Keys } from "../tracks";

/**
 * Two swings of a recorded person (Carnegie Mellon, subject 124 trial 7; see LICENSES.md), measured
 * by `packages/scene3d/scripts/motion/recorded/swing.py` and turned into the batter's frame, lightly smoothed. Seconds from
 * bat meeting ball at the recording's own, slow, tempo.
 */
export interface RecordedSwing {
  /** `[t, yaw, pitch, roll]`, degrees; the chest is relative to the hips. */
  hips: Keys;
  chest: Keys;
}

export const RECORDED_SWINGS: readonly RecordedSwing[] = [
  // Long stride, back leg driving through.
  {
    hips: [
      [-0.7, -14, 8, 0],
      [-0.4, -7, 14, 0],
      [-0.25, -4, 17, 0],
      [-0.2, -1, 17, -1],
      [-0.15, 7, 16, -2],
      [-0.1, 27, 12, -3],
      [-0.05, 51, 6, -3],
      [0, 69, 1, -4],
      [0.05, 75, 0, -2],
      [0.1, 76, 2, 0],
      [0.15, 79, 4, 0],
      [0.25, 94, 8, -4],
      [0.35, 110, 11, -5],
      [0.45, 121, 15, -6],
    ],
    chest: [
      [-0.7, -1, 19, 3],
      [-0.4, -8, 22, 8],
      [-0.25, -9, 23, 9],
      [-0.2, -9, 22, 12],
      [-0.15, -11, 20, 20],
      [-0.1, -13, 16, 29],
      [-0.05, -12, 10, 38],
      [0, -4, 2, 43],
      [0.05, 3, -6, 43],
      [0.1, 17, -12, 40],
      [0.15, 29, -19, 35],
      [0.2, 41, -24, 27],
      [0.25, 47, -24, 19],
      [0.35, 48, -18, 4],
      [0.45, 46, -12, -6],
    ],
  },
  // Short toe tap, turning in place and leaning away at the end.
  {
    hips: [
      [-0.54, -6, 8, -5],
      [-0.34, -2, 12, -1],
      [-0.24, 0, 13, -1],
      [-0.19, 5, 13, -1],
      [-0.14, 15, 12, 0],
      [-0.09, 32, 8, -1],
      [-0.04, 55, 2, 0],
      [0, 70, -4, 0],
      [0.06, 79, -9, 2],
      [0.11, 81, -7, 5],
      [0.16, 85, -5, 4],
      [0.26, 110, -2, -3],
      [0.36, 118, 3, -4],
    ],
    chest: [
      [-0.54, 6, 17, 5],
      [-0.34, -1, 18, 4],
      [-0.24, -3, 18, 7],
      [-0.19, -5, 18, 9],
      [-0.14, -7, 18, 14],
      [-0.09, -7, 17, 23],
      [-0.04, -6, 12, 31],
      [0, -1, 5, 37],
      [0.06, 7, -5, 39],
      [0.11, 20, -15, 37],
      [0.16, 35, -24, 32],
      [0.21, 47, -32, 21],
      [0.26, 52, -34, 8],
      [0.36, 54, -28, -2],
    ],
  },
];
