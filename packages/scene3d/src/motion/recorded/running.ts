import type { ArmGoal } from "../arms";
import { boneOffset, REST_SKELETON } from "../skeleton";
import { solveTorso } from "../solver";
import { buildTrack, type Keys, sampleTrack, type Track } from "../tracks";
import { add, DEG, lerp, rotate, smooth } from "../vec";
import { armOf, LEFT_ARM, RIGHT_ARM, unpack } from "./people";
import running from "./running.json";

/**
 * Real people running: motion capture from Carnegie Mellon University, baked by
 * `packages/scene3d/scripts/motion/recorded/running.py`, which also documents the columns. Two joggers and
 * one quick runner; everything between and beyond their speeds is blended from them.
 */
type Runner = keyof typeof running;

/** What a runner's feet do in one cycle, as `Gait` wants it. */
export const recordedFeet = (runner: Runner) => {
  const { speed, stride, strike, toeOff, roll, swing } = running[runner];
  const evenly = <T>(rows: readonly T[], row: (value: T) => readonly number[]): Keys =>
    rows.map((value, i) => [i / (rows.length - 1), ...row(value)]);
  return {
    speed,
    stride,
    strike,
    toeOff,
    roll: evenly(roll, (lift) => [lift]),
    swing: evenly(swing, ([height, share, lift]) => [
      Math.max(0, height) / 1000,
      lerp(toeOff, strike, share / 100),
      lift,
    ]),
  };
};

interface Cycle {
  track: Track;
  mean: number[];
}
const cycles = new Map<Runner, Cycle>();
const cycleOf = (runner: Runner): Cycle => {
  let cycle = cycles.get(runner);
  if (!cycle) {
    const rows = unpack(running[runner].body, 27);
    const count = rows.length;
    const mean = rows[0].map((_, c) => rows.reduce((sum, row) => sum + row[c], 0) / count);
    // One row more on either side, so the cycle closes without a corner.
    const round = [rows[count - 1], ...rows, rows[0], rows[1]];
    cycle = { track: buildTrack(round.map((row, i) => [(i - 1) / count, ...row])), mean };
    cycles.set(runner, cycle);
  }
  return cycle;
};

export interface RunningBody {
  /** Metres; height above the ground, the rest away from the line of travel. */
  pelvis: readonly number[];
  /** Yaw, pitch and roll in degrees. */
  hips: readonly number[];
  chest: readonly number[];
  /** Where the face points, degrees to the left of the way ahead. */
  gaze: number;
  armL: ArmGoal;
  armR: ArmGoal;
}

export interface RunningMoment {
  /** 0 as the left foot lands, 0.5 as the right one does. */
  phase: number;
  /** 0 the easy joggers, 1 the quick runner. */
  urgency: number;
  /** Which jogger, 0 to 1. */
  style: number;
  /** How far everything swings, as a share of the recording. */
  size: number;
  /** 0 to 1: how hard the arms are driven. The quick runner was not flat out; people here get there. */
  arms: number;
}

/** The column that turns the chest over the hips. */
const TRUNK: ReadonlySet<number> = new Set([6]);
/**
 * Our spine turns as one piece, so the quick runner's shoulders would swing farther than they did,
 * and the head from side to side with them. Measured on the shoulders and the head themselves.
 */
const STEADIER: Record<Runner, number> = { jogA: 0.85, jogB: 0.85, run: 0.68 };

/** Share of the sideways lean of the back that the chest takes out again, as theirs did. */
const LEVEL = 0.5;
/** Degrees that the shoulders are out to the left of the hips. */
const leansAside = (hips: readonly number[], chest: readonly number[]): number => {
  const turned = ([yaw, pitch, roll]: readonly number[]) =>
    [yaw * DEG, pitch * DEG, roll * DEG] as const;
  const { chestOrigin, chest: upper } = solveTorso(
    { pelvis: [0, 0, 0], pelvisRot: turned(hips), chestRot: turned(chest) },
    REST_SKELETON,
  );
  const [x, y] = add(chestOrigin, rotate(upper, boneOffset(REST_SKELETON, "neck_01")));
  return Math.atan2(x, y) / DEG;
};

/** How much farther than recorded the hands go at full speed, and how much higher in front, metres. */
const PUMP = { swing: 0.35, up: 0.16 };
/** Columns of a wrist, from the shoulder: up, and forward. */
const [UP, AHEAD] = [1, 2];
/** Metres from the shoulder from which a hand is held in, and how much farther it may still get. */
const BENT = { from: 0.4, by: 0.08 };
/** An elbow opens as the hand comes past the hip, but nobody runs with a straight arm. */
const keepBent = (row: number[], from: number): void => {
  const reach = Math.hypot(row[from], row[from + UP], row[from + AHEAD]) / 1000;
  const over = reach - BENT.from;
  if (over <= 0) return;
  const k = (BENT.from + BENT.by * (1 - Math.exp(-over / BENT.by))) / reach;
  for (const c of [0, UP, AHEAD]) row[from + c] *= k;
};
/** Swings an arm as hard as somebody does who sprints: far back, and up to the chin in front. */
const pumped = (row: number[], mean: number[], { from, arms }: { from: number; arms: number }) => {
  const out = [...row];
  const swing = 1 + PUMP.swing * arms;
  for (const c of [from + UP, from + AHEAD]) out[c] = mean[c] + (row[c] - mean[c]) * swing;
  const ahead = Math.max(0, row[from + AHEAD] - mean[from + AHEAD]) / 1000;
  out[from + UP] += 1000 * PUMP.up * arms * Math.min(1, ahead / 0.25);
  keepBent(out, from);
  return out;
};

/** Everything above the feet of someone running. */
export const recordedRun = ({ phase, urgency, style, size, arms }: RunningMoment): RunningBody => {
  const sampled = (runner: Runner): number[] => {
    const { track, mean } = cycleOf(runner);
    const row = sampleTrack(track, phase - Math.floor(phase)).map(
      (v, c) =>
        mean[c] + (v - mean[c]) * (TRUNK.has(c) ? Math.min(1, size) * STEADIER[runner] : size),
    );
    return [LEFT_ARM, RIGHT_ARM].reduce((out, from) => pumped(out, mean, { from, arms }), row);
  };
  const mixed = (a: number[], b: number[], k: number): number[] =>
    a.map((v, c) => lerp(v, b[c], k));
  let row = urgency < 1 ? mixed(sampled("jogA"), sampled("jogB"), smooth(style)) : [];
  if (urgency > 0) row = urgency < 1 ? mixed(row, sampled("run"), urgency) : sampled("run");
  const hips = row.slice(3, 6).map((v) => v / 10);
  const [yaw, pitch, roll] = row.slice(6, 9).map((v) => v / 10);
  return {
    pelvis: row.slice(0, 3).map((v) => v / 1000),
    hips,
    chest: [yaw, pitch, roll + LEVEL * leansAside(hips, [yaw, pitch, roll])],
    gaze: row[9] / 10,
    armL: armOf(row, LEFT_ARM),
    armR: armOf(row, RIGHT_ARM),
  };
};
