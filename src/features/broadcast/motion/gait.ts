import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, FOREARM, hand, UPPER_ARM } from "./arms";
import type { FootGoal, Frame } from "./frame";
import type { Side } from "./skeleton";
import { buildTrack, type Keys, sampleTrack, type Track } from "./tracks";
import { addScaled, clamp, DEG, lerp } from "./vec";

/**
 * Locomotion. The cycle advances with distance travelled, never with time, and the stride
 * length is fixed per gait, so a foot on the ground moves back through the actor's frame exactly
 * as fast as the actor moves forward: it is stationary in the world at any speed.
 */
export interface Gait {
  /** Metres covered by one full cycle (two steps). */
  stride: number;
  /** Where the ball of the foot lands and leaves, relative to the origin. */
  strike: number;
  toeOff: number;
  /** Airborne path of one foot: `[phase 0…1 of the swing, height, z, heelLift]`. */
  swing: Keys;
  /** Heel lift during stance: `[fraction of stance, degrees]`. Negative lands on the heel. */
  roll: Keys;
  width: number;
  pelvisHeight: number;
  bounce: number;
  /** Phase of the lowest point, as a fraction of a step after foot strike. */
  lowAt: number;
  lean: number;
  hipTurn: number;
  hipDrop: number;
  /** Upper-arm swing forward and back, and elbow bend, degrees. */
  armForward: number;
  armBack: number;
  elbow: number;
  /** Speed at which the gait looks as authored. */
  speed: number;
}

export const WALK: Gait = {
  stride: 1.52,
  strike: 0.42,
  toeOff: -0.38,
  swing: [
    [0, 0, -0.38, 54],
    [0.25, 0.09, -0.24, 48],
    [0.55, 0.05, 0.16, 12],
    [0.85, 0.045, 0.42, -16],
    [1, 0, 0.42, -18],
  ],
  roll: [
    [0, -18],
    [0.16, 0],
    [0.62, 0],
    [1, 54],
  ],
  width: 0.09,
  pelvisHeight: 0.965,
  bounce: 0.018,
  lowAt: 0.12,
  lean: 3,
  hipTurn: 6,
  hipDrop: 3,
  armForward: 22,
  armBack: 20,
  elbow: 22,
  speed: 1.4,
};

export const JOG: Gait = {
  stride: 2.35,
  strike: 0.36,
  toeOff: -0.46,
  swing: [
    [0, 0, -0.46, 58],
    [0.28, 0.27, -0.5, 78],
    [0.55, 0.25, 0.02, 40],
    [0.8, 0.13, 0.42, 2],
    [1, 0, 0.36, -4],
  ],
  roll: [
    [0, -4],
    [0.2, 0],
    [0.5, 4],
    [1, 58],
  ],
  width: 0.07,
  pelvisHeight: 0.93,
  bounce: 0.035,
  lowAt: 0.25,
  lean: 7,
  hipTurn: 8,
  hipDrop: 4,
  armForward: 38,
  armBack: 42,
  elbow: 85,
  speed: 3.4,
};

export const RUN: Gait = {
  stride: 4.3,
  strike: 0.34,
  toeOff: -0.46,
  swing: [
    [0, 0, -0.46, 66],
    [0.17, 0.3, -0.64, 92],
    [0.36, 0.52, -0.36, 88],
    [0.58, 0.44, 0.3, 42],
    [0.78, 0.27, 0.62, 12],
    [0.92, 0.09, 0.52, 6],
    [1, 0, 0.34, 6],
  ],
  roll: [
    [0, 6],
    [0.3, 3],
    [0.55, 14],
    [1, 66],
  ],
  width: 0.05,
  pelvisHeight: 0.93,
  bounce: 0.042,
  lowAt: 0.22,
  lean: 11,
  hipTurn: 11,
  hipDrop: 4,
  armForward: 62,
  armBack: 62,
  elbow: 92,
  speed: 7.5,
};

interface GaitTracks {
  swing: Track;
  roll: Track;
}
const compiled = new Map<Gait, GaitTracks>();
const tracksOf = (gait: Gait): GaitTracks => {
  let tracks = compiled.get(gait);
  if (!tracks) {
    // Ghost keys carry the stance's backward motion into lift-off and touch-down, so the foot
    // meets the ground already moving with it.
    const { swing, strike, toeOff, stride } = gait;
    const air = 1 - (strike - toeOff) / stride;
    const slip = 0.03;
    const drift = slip * air * stride;
    const [first, last] = [swing[0], swing[swing.length - 1]];
    tracks = {
      swing: buildTrack([
        [-slip, 0, toeOff + drift, first[3]],
        ...swing,
        [1 + slip, 0, strike - drift, last[3]],
      ]),
      roll: buildTrack(gait.roll),
    };
    compiled.set(gait, tracks);
  }
  return tracks;
};

const footAt = (gait: Gait, phase: number, side: Side, vigor: number): FootGoal => {
  const { swing, roll } = tracksOf(gait);
  const x = (side === "l" ? 1 : -1) * gait.width;
  const yaw = (side === "l" ? 5 : -5) * DEG;
  const stance = (gait.strike - gait.toeOff) / gait.stride;
  if (phase < stance) {
    const [pitch] = sampleTrack(roll, phase / stance);
    const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
    return { ball: [x, heel, gait.strike - phase * gait.stride], yaw, pitch: pitch * DEG };
  }
  const [height, z, pitch] = sampleTrack(swing, (phase - stance) / (1 - stance));
  const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
  return { ball: [x, Math.max(0, height * vigor) + heel, z], yaw, pitch: pitch * DEG };
};

/** Arm pumping fore and aft in the plane of travel; `swing` is -1 (back) … 1 (forward). */
export const pumpArm = (side: Side, gait: Gait, swing: number, vigor: number): ArmGoal => {
  const effort = lerp(0.5, 1, clamp(vigor, 0, 1));
  const shoulder = (swing > 0 ? gait.armForward : gait.armBack) * swing * effort * DEG;
  const elbow = (gait.elbow + 12 * swing * effort) * DEG;
  // The hand crosses toward the breastbone in front and clears the hip behind.
  const out = 0.16 + 0.12 * Math.max(0, -swing);
  const inward = 0.3 * Math.max(0, swing);
  const upper: Vec3 = [
    UPPER_ARM * out,
    -UPPER_ARM * Math.cos(shoulder),
    UPPER_ARM * Math.sin(shoulder),
  ];
  const wrist: Vec3 = [
    upper[0] - FOREARM * inward,
    upper[1] - FOREARM * Math.cos(shoulder + elbow),
    upper[2] + FOREARM * Math.sin(shoulder + elbow),
  ];
  return hand(side, wrist, { elbow: addScaled(upper, wrist, -0.5), turn: 8, flex: 4 });
};

export const gaitFrame = (gait: Gait, travelled: number, speed: number, style: number): Frame => {
  const cycle = travelled / gait.stride;
  const phaseL = cycle - Math.floor(cycle);
  const phaseR = (phaseL + 0.5) % 1;
  const vigor = clamp(Math.abs(speed) / gait.speed, 0.35, 1.15);
  const stance = (gait.strike - gait.toeOff) / gait.stride;
  // One swing of the arms per cycle, opposite to the legs, mid-swing at mid-stance.
  const turn = Math.cos(2 * Math.PI * (phaseL - 0.02));
  const step = 2 * Math.PI * (2 * phaseL - 2 * stance * gait.lowAt * 2);
  const height = gait.pelvisHeight - gait.bounce * vigor * Math.cos(step);
  const sway = Math.sin(2 * Math.PI * (phaseL + 0.25 - stance / 2));
  const lean = gait.lean * lerp(0.6, 1.1, clamp(vigor, 0, 1)) + (style - 0.5) * 2;
  const hipYaw = -gait.hipTurn * turn * vigor;
  const pelvis: Vec3 = [gait.width * 0.32 * sway, height, 0];
  return {
    pelvis,
    pelvisRot: [hipYaw * DEG, lean * 0.7 * DEG, gait.hipDrop * sway * vigor * DEG],
    chestRot: [-hipYaw * 2.1 * DEG, lean * 0.45 * DEG, -gait.hipDrop * 0.9 * sway * vigor * DEG],
    look: [0, 1.62, 12],
    armL: pumpArm("l", gait, -turn, vigor),
    armR: pumpArm("r", gait, turn, vigor),
    footL: footAt(gait, phaseL, "l", vigor),
    footR: footAt(gait, phaseR, "r", vigor),
    gripL: 0.45,
    gripR: 0.45,
    bat: null,
  };
};
