import type { Vec3 } from "@feat/broadcast/field/geometry";

import { type ArmGoal, FOREARM, hand, UPPER_ARM } from "./arms";
import type { FootGoal, Frame } from "./frame";
import { recordedStroll } from "./recorded/people";
import type { Side } from "./skeleton";
import { buildTrack, type Keys, sampleTrack, type Track } from "./tracks";
import { addScaled, clamp, DEG, lerp, smooth } from "./vec";

/**
 * Locomotion. The cycle advances with distance travelled, never with time: each foot is put down
 * at a spot and stays there while the body passes over it, whatever the speed does meanwhile.
 *
 * Step length and time on the ground follow measured running, 3.5 to 9 m/s: Dorn, Schache and
 * Pandy, J Exp Biol 215 (2012), table 2; foot placement at speed from Bissas et al. (2019).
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
  lean: 3,
  hipTurn: 6,
  hipDrop: 3,
  armForward: 22,
  armBack: 20,
  elbow: 22,
  speed: 1.4,
};

export const JOG: Gait = {
  stride: 2.6,
  strike: 0.38,
  toeOff: -0.5,
  swing: [
    [0, 0, -0.5, 58],
    [0.28, 0.27, -0.55, 78],
    [0.55, 0.25, 0.02, 40],
    [0.8, 0.13, 0.42, 2],
    [1, 0, 0.38, -4],
  ],
  roll: [
    [0, -4],
    [0.2, 0],
    [0.5, 4],
    [1, 58],
  ],
  width: 0.07,
  pelvisHeight: 0.93,
  bounce: 0.036,
  lean: 8,
  hipTurn: 8,
  hipDrop: 4,
  armForward: 30,
  armBack: 42,
  elbow: 85,
  speed: 3.4,
};

export const RUN: Gait = {
  stride: 4.06,
  strike: 0.39,
  toeOff: -0.53,
  swing: [
    [0, 0, -0.53, 69],
    [0.17, 0.32, -0.7, 92],
    [0.36, 0.52, -0.36, 88],
    [0.58, 0.44, 0.3, 42],
    [0.78, 0.27, 0.62, 12],
    [0.92, 0.09, 0.52, 6],
    [1, 0, 0.39, 6],
  ],
  roll: [
    [0, 6],
    [0.3, 3],
    [0.55, 17],
    [1, 69],
  ],
  width: 0.05,
  pelvisHeight: 0.895,
  bounce: 0.028,
  lean: 13,
  hipTurn: 11,
  hipDrop: 4,
  armForward: 42,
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
    const span = strike - toeOff;
    const air = stride - span;
    const slip = 0.03;
    // Fore-aft position as a share of the way from lift-off to landing, so it fits any step.
    const along = (z: number): number => (z - toeOff) / span;
    const drift = (slip * air) / span;
    const [first, last] = [swing[0], swing[swing.length - 1]];
    tracks = {
      swing: buildTrack([
        [-slip, 0, drift, first[3]],
        ...swing.map(([u, height, z, lift]) => [u, height, along(z), lift]),
        [1 + slip, 0, 1 - drift, last[3]],
      ]),
      roll: buildTrack(gait.roll),
    };
    compiled.set(gait, tracks);
  }
  return tracks;
};

/** One step: where the body was when a foot came down, and how fast it was going. */
export interface Footfall {
  /** Distance travelled at the landing, metres. */
  at: number;
  speed: number;
  /** Change of speed, m/s². */
  push: number;
}

/** Everything about a step that depends on speed. */
interface Step extends Footfall {
  length: number;
  strike: number;
  contact: number;
}

/** Jogging grows into sprinting: 0 at a jog's pace, 1 at a sprint's. */
const urgency = (gait: Gait, speed: number): number =>
  gait === WALK ? 0 : smooth((speed - JOG.speed) / (RUN.speed - JOG.speed));

const STEP_LENGTHS: readonly (readonly [speed: number, metres: number])[] = [
  [0, 0.5],
  [2, 0.95],
  [3.5, 1.31],
  [5.17, 1.7],
  [6.96, 1.99],
  [9, 2.07],
];

/** Length of one step. Someone building up speed takes shorter, quicker ones. */
export const stepLength = (gait: Gait, speed: number, push = 0): number => {
  if (gait === WALK) return clamp(0.42 + 0.243 * speed, 0.4, 0.95);
  let i = 1;
  while (i < STEP_LENGTHS.length - 1 && STEP_LENGTHS[i][0] < speed) i += 1;
  const [[v0, l0], [v1, l1]] = [STEP_LENGTHS[i - 1], STEP_LENGTHS[i]];
  const steady = lerp(l0, l1, clamp((speed - v0) / (v1 - v0), 0, 1));
  return steady * (1 - 0.18 * clamp(push / 4, 0, 1));
};

/**
 * Lays out the steps of one journey ahead of time. `distanceAt` never decreases. The left foot
 * lands at the start, and a whole number of steps fits exactly, so the journey ends in a landing;
 * at speed it ends on the left foot, which is how a slide begins.
 */
export const planFootfalls = (
  gait: Gait,
  distanceAt: (t: number) => number,
  t0: number,
  t1: number,
): Footfall[] => {
  // Distance is read once at even moments; everything else comes from those readings.
  const count = Math.max(2, Math.ceil((t1 - t0) / 0.05));
  const tick = Math.max(1e-6, (t1 - t0) / count);
  const at = Array.from({ length: count + 1 }, (_, i) => distanceAt(t0 + i * tick));
  const between = (values: readonly number[], x: number): number => {
    const i = clamp(Math.floor(x), 0, count - 1);
    return lerp(values[i], values[i + 1], clamp(x - i, 0, 1));
  };
  /** Rate of change around a moment, over a stretch wide enough to smooth the path's corners. */
  const rate = (values: readonly number[], reach: number): number[] =>
    values.map((_, i) => {
      const [from, to] = [Math.max(0, i - reach), Math.min(count, i + reach)];
      return (values[to] - values[from]) / ((to - from) * tick);
    });
  const speed = rate(at, 2);
  const push = rate(speed, 2);
  const lengths = speed.map((v, i) => stepLength(gait, v, push[i]));
  // How many steps the way takes so far; the total may end in a fraction.
  const steps = [0];
  for (let i = 1; i <= count; i += 1) {
    steps.push(steps[i - 1] + ((at[i] - at[i - 1]) * 2) / (lengths[i - 1] + lengths[i]));
  }
  const raw = steps[count];
  const whole =
    speed[count] > 3 && raw > 3 ? 2 * Math.round(raw / 2) : Math.max(1, Math.round(raw));
  const falls: Footfall[] = [];
  let i = 0;
  for (let n = 0; n <= whole; n += 1) {
    const goal = (raw * n) / whole;
    while (i < count - 1 && steps[i + 1] < goal) i += 1;
    const x = n === whole ? count : i + (goal - steps[i]) / Math.max(1e-9, steps[i + 1] - steps[i]);
    falls.push({ at: between(at, x), speed: between(speed, x), push: between(push, x) });
  }
  return falls;
};

/** Steps before, inside and after a plan; without one, steps of the gait's own length. */
const stepAt = (gait: Gait, falls: readonly Footfall[] | undefined, n: number): Step => {
  let fall: Footfall;
  let length: number;
  const count = falls ? falls.length - 1 : 0;
  if (!falls || count < 1) {
    length = gait.stride / 2;
    fall = { at: n * length, speed: gait.speed, push: 0 };
  } else if (n < 0) {
    length = falls[1].at - falls[0].at;
    fall = { ...falls[0], at: falls[0].at + n * length };
  } else if (n >= count) {
    length = falls[count].at - falls[count - 1].at;
    fall = { ...falls[count], at: falls[count].at + (n - count) * length };
  } else {
    length = falls[n + 1].at - falls[n].at;
    fall = falls[n];
  }
  const k = urgency(gait, fall.speed);
  const own = gait === WALK ? WALK : JOG;
  const reach = clamp(length / lerp(own.stride / 2, RUN.stride / 2, k), 0.3, 1.06);
  const strike = lerp(own.strike, RUN.strike, k) * reach;
  const toeOff = lerp(own.toeOff, RUN.toeOff, k) * reach;
  return { ...fall, length, strike, contact: strike - toeOff };
};

/** Values of a speed-dependent track, between the jog's and the sprint's. */
const sampleBoth = (gait: Gait, name: keyof GaitTracks, at: number, k: number): number[] => {
  const own = sampleTrack(tracksOf(gait === WALK ? WALK : JOG)[name], at);
  if (gait === WALK || k <= 0) return own;
  const fast = sampleTrack(tracksOf(RUN)[name], at);
  return own.map((v, i) => lerp(v, fast[i], k));
};

/** A foot, given the step it last landed on and the one it will land on next. */
const footAt = (
  gait: Gait,
  { from, to, at }: { from: Step; to: Step; at: number },
  side: Side,
  vigor: number,
): FootGoal => {
  const x = (side === "l" ? 1 : -1) * gait.width;
  const yaw = (side === "l" ? 5 : -5) * DEG;
  const gone = at - from.at;
  const k = urgency(gait, from.speed);
  if (gone < from.contact) {
    const [pitch] = sampleBoth(gait, "roll", gone / from.contact, k);
    const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
    return { ball: [x, heel, from.strike - gone], yaw, pitch: pitch * DEG };
  }
  const u = clamp((gone - from.contact) / (to.at - from.at - from.contact), 0, 1);
  const [height, along, pitch] = sampleBoth(gait, "swing", u, lerp(k, urgency(gait, to.speed), u));
  const z = lerp(from.strike - from.contact, to.strike, along);
  const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
  return { ball: [x, Math.max(0, height * vigor) + heel, z], yaw, pitch: pitch * DEG };
};

/** Arm pumping fore and aft in the plane of travel; `swing` is -1 (back) … 1 (forward). */
export type ArmSwing = Pick<Gait, "armForward" | "armBack" | "elbow">;
export const pumpArm = (side: Side, gait: ArmSwing, swing: number, vigor: number): ArmGoal => {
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

export interface GaitMoment {
  travelled: number;
  speed: number;
  style: number;
  footfalls?: readonly Footfall[];
}

/** How fast the recorded person was walking, metres a second in our size. */
const RECORDED_PACE = 0.95;

export const gaitFrame = (
  gait: Gait,
  { travelled, speed, style, footfalls }: GaitMoment,
): Frame => {
  // The step under way: the last landing at or before this point.
  let n = Math.floor((2 * travelled) / gait.stride);
  if (footfalls && footfalls.length > 1) {
    const last = footfalls.length - 1;
    if (travelled < footfalls[0].at) n = -1;
    else {
      n = 0;
      while (n < last && footfalls[n + 1].at <= travelled) n += 1;
    }
  }
  const step = (i: number): Step => stepAt(gait, footfalls, i);
  const [now, next] = [step(n), step(n + 1)];
  const progress = clamp((travelled - now.at) / Math.max(1e-6, next.at - now.at), 0, 1);
  const onLeft = ((n % 2) + 2) % 2 === 0;

  const pace = footfalls ? lerp(now.speed, next.speed, progress) : speed;
  const k = urgency(gait, footfalls ? pace : gait.speed);
  const own = gait === WALK ? WALK : JOG;
  const mix = (name: "pelvisHeight" | "bounce" | "lean" | "hipTurn" | "hipDrop"): number =>
    lerp(own[name], RUN[name], k);
  const vigor = clamp(Math.abs(pace) / lerp(own.speed, RUN.speed, k), 0.35, 1.1);

  // One swing of the arms per cycle, opposite to the legs, mid-swing at mid-stance.
  const phaseL = (progress + (onLeft ? 0 : 1)) / 2;
  const turn = Math.cos(2 * Math.PI * (phaseL - 0.02));
  // Lowest halfway through the time on the ground.
  const low = lerp(now.contact / now.length, next.contact / next.length, progress) / 2;
  const height =
    mix("pelvisHeight") - mix("bounce") * vigor * Math.cos(2 * Math.PI * (progress - low));
  const sway = Math.sin(2 * Math.PI * (phaseL + 0.25 - low / 2));
  // The body leans into a start and sits back against a stop.
  const push = lerp(now.push, next.push, progress);
  const lean =
    mix("lean") * lerp(0.6, 1.1, clamp(vigor, 0, 1)) +
    clamp(push * 2.6, -8, 14) * (gait === WALK ? 0.3 : 1) +
    (style - 0.5) * 2;
  const hipYaw = -mix("hipTurn") * turn * vigor;
  const drop = mix("hipDrop") * sway * vigor;
  const arms: ArmSwing = {
    armForward: lerp(own.armForward, RUN.armForward, k),
    armBack: lerp(own.armBack, RUN.armBack, k),
    elbow: lerp(own.elbow, RUN.elbow, k),
  };
  const [before, after] = [step(n - 1), step(n + 2)];
  const standing = { from: now, to: after, at: travelled };
  const swinging = { from: before, to: next, at: travelled };
  const footL = footAt(gait, onLeft ? standing : swinging, "l", vigor);
  const footR = footAt(gait, onLeft ? swinging : standing, "r", vigor);
  if (gait === WALK) {
    // Feet are placed by the plan, the rest of the body is someone's real walk in the same phase.
    const strides = Math.floor(n / 2) + phaseL + Math.round(style * 5);
    const size = clamp(Math.abs(pace) / RECORDED_PACE, 0.25, 1.35) * lerp(0.85, 1.15, style);
    const { pelvis, hips, chest, look, armL, armR } = recordedStroll(strides, size);
    return {
      pelvis: [pelvis[0], WALK.pelvisHeight + pelvis[1], pelvis[2]],
      pelvisRot: [hips[0] * DEG, (hips[1] + lean * 0.5) * DEG, hips[2] * DEG],
      chestRot: [chest[0] * DEG, (chest[1] + lean * 0.7) * DEG, chest[2] * DEG],
      look: [12 * Math.sin(look[0] * DEG), 1.5 - 12 * Math.sin(look[1] * DEG), 12],
      armL,
      armR,
      footL,
      footR,
      gripL: 0.5,
      gripR: 0.4,
      bat: null,
    };
  }
  return {
    pelvis: [gait.width * 0.32 * sway, height, 0],
    pelvisRot: [hipYaw * DEG, lean * 0.7 * DEG, drop * DEG],
    chestRot: [-hipYaw * 2.1 * DEG, lean * 0.45 * DEG, -drop * 0.9 * DEG],
    look: [0, 1.62, 12],
    armL: pumpArm("l", arms, -turn, vigor),
    armR: pumpArm("r", arms, turn, vigor),
    footL,
    footR,
    gripL: 0.55,
    gripR: 0.55,
    bat: null,
  };
};
