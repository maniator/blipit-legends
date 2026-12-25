import { type ArmGoal, unpackArm } from "../arms";
import type { Keys, Track } from "../tracks";
import { buildTrack, sampleTrack } from "../tracks";
import { DEG } from "../vec";
import people from "./people.json";

/**
 * Real people standing about: motion capture from the Microsoft Rocketbox library (MIT), baked by
 * `packages/scene3d/scripts/motion/recorded/bake.py`, which also documents the rows. Someone who is
 * really standing never stops moving, and that is what authored poses lack.
 */
type Row = readonly number[];
type Kind = keyof typeof people.clips;

export interface PackedTake {
  seconds: number;
  width: number;
  rows: string;
}
export interface Take {
  seconds: number;
  rows: Row[];
}

export const unpack = (packed: string, width: number): Row[] => {
  const bytes = atob(packed);
  const steps: number[] = [];
  let value = 0;
  let shift = 0;
  for (let i = 0; i < bytes.length; i += 1) {
    const byte = bytes.charCodeAt(i);
    value |= (byte & 127) << shift;
    shift += 7;
    if (byte < 128) {
      steps.push((value >>> 1) ^ -(value & 1));
      value = 0;
      shift = 0;
    }
  }
  const count = steps.length / width;
  const rows = Array.from({ length: count }, () => new Array<number>(width).fill(0));
  for (let c = 0; c < width; c += 1) {
    let sum = 0;
    for (let i = 0; i < count; i += 1) {
      sum += steps[c * count + i];
      rows[i][c] = sum;
    }
  }
  return rows;
};

const takes = new WeakMap<PackedTake, Take>();
const open = (packed: PackedTake): Take => {
  let take = takes.get(packed);
  if (!take) {
    const { seconds, rows, width } = packed;
    takes.set(packed, (take = { seconds, rows: unpack(rows, width) }));
  }
  return take;
};
const takeOf = (kind: Kind, nth: number): Take => {
  const all = people.clips[kind];
  return open(all[nth % all.length]);
};

const pelvisOf = (r: Row): number[] => [r[0] / 1000, r[1] / 1000 - SOFT_KNEES, r[2] / 1000];
const tenths = (r: Row, from: number): number[] => [
  r[from] / 10,
  r[from + 1] / 10,
  r[from + 2] / 10,
];
/** The recorded people stand with locked knees, in flat shoes. */
const SOFT_KNEES = 0.012;
const EYES = 1.5;
const FAR = 15;
const lookOf = (r: Row): number[] => {
  const [yaw, pitch] = [(r[9] / 10) * DEG, (r[10] / 10) * DEG];
  return [
    FAR * Math.sin(yaw) * Math.cos(pitch),
    EYES - FAR * Math.sin(pitch),
    FAR * Math.cos(yaw) * Math.cos(pitch),
  ];
};
export const armOf = (r: Row, from: number): ArmGoal => {
  const at = r.slice(from, from + 3).map((v) => v / 1000);
  const reach = Math.hypot(...at);
  const elbow = r.slice(from + 3, from + 6).map((v) => v / 100);
  return unpackArm([...at.map((v) => v / reach), reach, ...elbow, r[from + 6], r[from + 7]]);
};
export const LEFT_ARM = 11;
export const RIGHT_ARM = 19;
const FEET = 27;
const footOf = (r: Row, from: number): number[] => [
  r[from] / 1000,
  r[from + 1] / 1000,
  r[from + 2] / 1000,
  r[from + 3],
  r[from + 4],
];

type ArmKey = readonly [t: number, goal: ArmGoal];

export interface Stance {
  pelvis: Row;
  hips: Row;
  chest: Row;
  look: Row;
  footL: Row;
  footR: Row;
  armL: ArmGoal;
  armR: ArmGoal;
}
export const stanceOf = (r: Row): Stance => ({
  pelvis: pelvisOf(r),
  hips: tenths(r, 3),
  chest: tenths(r, 6),
  look: lookOf(r),
  footL: footOf(r, FEET),
  footR: footOf(r, FEET + 5),
  armL: armOf(r, LEFT_ARM),
  armR: armOf(r, RIGHT_ARM),
});

/** How the recorded people stand when they are not doing anything; every take begins here. */
export const RECORDED_STAND = stanceOf(people.neutral);

/** Seconds a cut take needs from the neutral pose and back to it. */
const EASE = 0.7;
const ease = (k: number): number => (k >= 1 ? 1 : k <= 0 ? 0 : k * k * (3 - 2 * k));

export interface TakeKeys {
  duration: number;
  pelvis: Keys;
  hips: Keys;
  chest: Keys;
  look: Keys;
  footL: Keys;
  footR: Keys;
  armL: readonly ArmKey[];
  armR: readonly ArmKey[];
}

/** A whole take as a clip's channels, leaving from the `neutral` pose and returning to it. */
export const takeKeys = (packed: PackedTake, neutral?: Row): TakeKeys =>
  keysOf(open(packed), { neutral });

/** The same for any rows; without `settle` seconds the take starts and ends as it was recorded. */
export const keysOf = (
  { seconds, rows }: Take,
  { settle = EASE, neutral = people.neutral }: { settle?: number; neutral?: Row } = {},
): TakeKeys => {
  const last = rows.length - 1;
  const keyed = rows.map((row, i) => {
    const t = (seconds * i) / last;
    const w = settle > 0 ? ease(t / settle) * ease((seconds - t) / settle) : 1;
    const eased = neutral.map((rest, c) => rest + ((row[c] ?? rest) - rest) * w);
    // Feet are never eased: a planted foot would slide.
    for (let c = FEET; c < neutral.length; c += 1) eased[c] = row[c] ?? neutral[c];
    return { t, pose: stanceOf(eased) };
  });
  const rowsFor = (name: Exclude<keyof Stance, "armL" | "armR">): Keys =>
    keyed.map(({ t, pose }) => [t, ...pose[name]]);
  const steps = rows[0].length > FEET;
  const rest = stanceOf(neutral);
  return {
    duration: seconds,
    pelvis: rowsFor("pelvis"),
    hips: rowsFor("hips"),
    chest: rowsFor("chest"),
    look: rowsFor("look"),
    footL: steps ? rowsFor("footL") : [[0, ...rest.footL]],
    footR: steps ? rowsFor("footR") : [[0, ...rest.footR]],
    armL: keyed.map(({ t, pose }) => [t, pose.armL]),
    armR: keyed.map(({ t, pose }) => [t, pose.armR]),
  };
};

/** The same take, slower or quicker, so that people sharing one don't start over together. */
export const paced = (take: TakeKeys, by: number): TakeKeys => {
  const later = <Key extends readonly [t: number, ...rest: unknown[]]>([t, ...row]: Key): Key =>
    [t * by, ...row] as unknown as Key;
  const keys = (rows: Keys): Keys => rows.map(([t, ...row]) => [t * by, ...row]);
  return {
    duration: take.duration * by,
    pelvis: keys(take.pelvis),
    hips: keys(take.hips),
    chest: keys(take.chest),
    look: keys(take.look),
    footL: keys(take.footL),
    footR: keys(take.footR),
    armL: take.armL.map(later),
    armR: take.armR.map(later),
  };
};
/** Everyone's own pace, a little either side of the recorded one. */
export const paceOf = (style: number): number => 0.88 + 0.27 * ((style * 7.3) % 1);

export const recordedTake = (kind: Kind, nth: number): TakeKeys => {
  const all = people.clips[kind];
  return takeKeys(all[nth % all.length]);
};

/** Strides before the recorded walk comes round again. */
export const RECORDED_STRIDES = people.walk.strides;

export interface Stroll {
  /** Metres and degrees away from a perfectly even walk. */
  pelvis: Row;
  hips: Row;
  chest: Row;
  look: Row;
  armL: ArmGoal;
  armR: ArmGoal;
}
let strollTracks: { body: Track; mean: number[]; strides: number } | null = null;

/**
 * The upper body of someone walking, `strides` whole left-to-left strides into the recording.
 * Six different strides follow one another before any comes round again. `size` scales how far
 * everything swings: faster walkers swing more.
 */
export const recordedStroll = (strides: number, size: number): Stroll => {
  if (!strollTracks) {
    const { rows, width, phases } = people.walk;
    const keys = unpack(rows, width);
    const mean = keys[0].map((_, c) => keys.reduce((sum, row) => sum + row[c], 0) / keys.length);
    const round = [...keys, keys[0]].map((row, i) => [i / phases, ...row]);
    strollTracks = { body: buildTrack(round), mean, strides: keys.length / phases };
  }
  const { body, mean, strides: all } = strollTracks;
  const row = sampleTrack(body, ((strides % all) + all) % all);
  const arms = row.map((v, c) => mean[c] + (v - mean[c]) * size);
  // An almost straight arm's elbow and wrist angles are mostly noise, so they keep their average.
  const armOfWalk = (from: number): ArmGoal =>
    armOf([...arms.slice(0, from + 3), ...mean.slice(from + 3)], from);
  const swing = (v: number): number => (v / 10) * size;
  return {
    pelvis: [0, 1, 2].map((c) => ((row[c] - mean[c]) / 1000) * size),
    hips: [swing(row[3]), swing(row[4] - mean[4]), swing(row[5])],
    chest: [swing(row[6]), swing(row[7] - mean[7]), swing(row[8])],
    look: [swing(row[9]), swing(row[10])],
    armL: armOfWalk(LEFT_ARM),
    armR: armOfWalk(RIGHT_ARM),
  };
};

/** Pelvis xyz in metres, then hips, chest and gaze turns in degrees, away from their average. */
const swayTracks = new Map<number, { track: Track; seconds: number }>();
const swayTrack = (nth: number) => {
  let sway = swayTracks.get(nth);
  if (!sway) {
    const { seconds, rows } = takeOf("stand", nth);
    const mean = rows[0]
      .slice(0, LEFT_ARM)
      .map((_, c) => rows.reduce((s, r) => s + r[c], 0) / rows.length);
    const last = rows.length - 1;
    const keys = rows.map((row, i) => [
      (seconds * i) / last,
      ...mean.map((m, c) => (row[c] - m) / (c < 3 ? 1000 : 10)),
    ]);
    swayTracks.set(nth, (sway = { track: buildTrack(keys), seconds }));
  }
  return sway;
};

/**
 * What a real body does underneath whatever else it is doing: breath, balance, weight drifting
 * from foot to foot. Zero at both ends of the movement it is added to.
 */
export const recordedSway = (nth: number, t: number, duration: number): number[] => {
  const { track, seconds } = swayTrack(nth);
  const edge = Math.min(EASE, duration / 4);
  const w = ease(t / edge) * ease((duration - t) / edge);
  // There and back again, for movements longer than the recording.
  const phase = t % (2 * seconds);
  const v = sampleTrack(track, phase < seconds ? phase : 2 * seconds - phase);
  return v.map((x) => x * w);
};
