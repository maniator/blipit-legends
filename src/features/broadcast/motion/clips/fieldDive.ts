import { hand } from "../arms";
import { pin } from "../clip";
import type { Keys } from "../tracks";
import type { AuthoredClip, ClipBuilder } from "./shared";
import { gatherL, gatherR, key, READY, readyArmL, readyArmR, STAND } from "./shared";

/** Full-extension dive; the glove side is a forehand, the far side a backhand. */
export const fieldDive: ClipBuilder = ({ target }): AuthoredClip => {
  const far = target ? target[0] < 0 : false;
  const d = far ? -1 : 1;
  const c = 0.46;
  const w = far ? -0.36 : 0.36;
  const gloveOut = far
    ? hand("l", [-0.42, 0.3, 0.12], { elbow: [0.2, -0.3, 0.9], turn: 70, flex: 0 })
    : hand("l", [0.02, 0.44, 0.27], { elbow: [0.3, -0.2, -0.9], turn: -30, flex: 0 });
  const leadFoot: Keys = [
    [0, w, 0, 0.1, d * 16, 6],
    [0.04, w, 0, 0.1, d * 20, 8],
    [0.14, w + d * 0.14, 0.05, 0.12, d * 50, 10],
    [0.24, w + d * 0.28, 0, 0.16, d * 62, 16],
    [0.36, w + d * 0.28, 0, 0.16, d * 66, 62, 0, 0.4],
    [c, w + d * 0.13, 0.2, 0.1, d * 68, 88, 0, 1],
    [0.6, d * 0.36, 0.1, 0.06, d * 68, 84, 0, 1],
    [0.8, d * 0.5, 0, 0.04, d * 66, 82, 0, 1],
    [1.05, d * 0.52, -0.03, 0.02, d * 62, 78, 0, 1],
    [1.22, d * 0.9, 0.02, 0.08, d * 40, 60, 0, 0.7],
    [1.42, d * 1.5, 0.018, 0.32, d * 14, 20, 0, 0.4],
    [1.8, d * 1.5, 0, 0.22, d * 12, 0],
  ];
  const pushFoot: Keys = [
    [0, -w, 0, 0.1, d * -16, 6],
    [0.18, -w, 0, 0.1, d * 24, 30],
    [0.26, -w, 0, 0.1, d * 40, 66, 0, 0.2],
    [0.36, d * -0.1, 0.24, 0.0, d * 56, 88, 0, 1],
    [c, d * 0.14, 0.34, -0.04, d * 64, 94, 0, 1],
    [0.62, d * 0.38, 0.07, -0.06, d * 66, 86, 0, 1],
    [0.8, d * 0.52, -0.04, -0.1, d * 66, 82, 0, 1],
    [1.1, d * 0.54, -0.07, -0.12, d * 58, 76, 0, 1],
    [1.5, d * 0.9, 0, -0.16, d * 20, 66, 0, 0.4],
    [1.66, d * 1.1, 0.06, 0.04, d * -4, 24],
    [1.82, d * 1.2, 0, 0.18, d * -14, 0],
  ];
  return {
    duration: 2.2,
    loop: false,
    markers: { plant: 0.6, catch: c },
    reach: { marker: "catch", with: "glove", before: 0.2, after: 0.7 },
    exit: { x: d * 1.35, z: 0.1, yaw: 0 },
    pelvis: [
      key(0, READY.pelvis),
      [0.14, d * 0.12, 0.7, -0.06],
      [0.26, d * 0.42, 0.62, 0.02],
      [0.36, d * 0.72, 0.5, 0.06],
      [c, d * 0.98, 0.34, 0.1],
      [0.6, d * 1.2, 0.17, 0.12],
      [0.8, d * 1.36, 0.15, 0.13],
      [1.02, d * 1.38, 0.18, 0.13],
      [1.2, d * 1.37, 0.31, 0.13],
      [1.4, d * 1.36, 0.47, 0.1],
      [1.7, d * 1.35, 0.76, 0.02],
      [2.15, d * 1.35, STAND.pelvis[1], 0.1],
    ],
    hips: [
      key(0, READY.hips),
      [0.14, d * 20, 34, d * -14],
      [0.28, d * 44, 48, d * -26],
      [c, d * 62, 74, d * -22],
      [0.6, d * 66, 86, d * -14],
      [1.05, d * 62, 82, d * -8],
      [1.4, d * 34, 56, 0],
      [1.7, d * 10, 34, 0],
      key(2.15, STAND.hips),
    ],
    chest: [
      key(0, READY.chest),
      [0.28, d * 10, 6, d * -8],
      [c, d * 14, -12, d * -10],
      [0.6, d * 8, -16, d * -6],
      [1.05, 0, -16, 0],
      [1.4, 0, 8, 0],
      key(2.15, STAND.chest),
    ],
    look: [
      [0, 0, 0.6, 10],
      [0.3, d * 2.4, 0.3, 1.5],
      [c, d * 2.6, 0.3, 0.6],
      [0.9, d * 3, 0.4, 1.2],
      [1.5, d * 1.4, 0.8, 8],
      [2.2, d * 1.35, 1, 18],
    ],
    armL: [
      [0, readyArmL],
      [0.24, hand("l", far ? [-0.32, 0.02, 0.3] : [0.24, 0.16, 0.3], { elbow: [0.5, -0.6, -0.3] })],
      [c - 0.02, gloveOut],
      [0.66, gloveOut],
      [0.95, hand("l", [0.1, 0.36, 0.2], { elbow: [0.8, -0.2, -0.4], turn: 20 })],
      [1.4, hand("l", [0.05, -0.2, 0.36], { elbow: [0.8, -0.4, -0.3] })],
      [2.05, gatherL],
    ],
    armR: [
      [0, readyArmR],
      [0.24, hand("r", [0.2, -0.2, 0.2], { turn: 40 })],
      [c, hand("r", [0.26, 0.06, 0.2], { elbow: [0.9, -0.2, -0.4], turn: 70, flex: -30 })],
      [0.62, hand("r", [0.28, 0.12, 0.1], { elbow: [0.9, 0, -0.5], turn: 80, flex: -55 })],
      [
        0.82,
        pin("r", [d * 1.84, 0.1, 0.13 + d * 0.5], {
          elbow: [0.9, 0.1, -0.5],
          turn: 80,
          flex: -60,
        }),
      ],
      [
        1.08,
        pin("r", [d * 1.84, 0.1, 0.13 + d * 0.5], {
          elbow: [0.9, 0.1, -0.5],
          turn: 80,
          flex: -60,
        }),
      ],
      [
        1.38,
        pin("r", [d * 1.84, 0.11, 0.13 + d * 0.5], {
          elbow: [0.9, 0.1, -0.5],
          turn: 80,
          flex: -60,
        }),
      ],
      [1.75, hand("r", [0.1, -0.35, 0.28], { turn: 30 })],
      [2.05, gatherR],
    ],
    footL: far ? pushFoot : leadFoot,
    footR: far ? leadFoot : pushFoot,
  };
};
