import type { ArmGoal } from "../arms";
import { buildTrack, type Keys, sampleTrack, type Track } from "../tracks";
import { lerp, smooth } from "../vec";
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
}

/** Everything above the feet of someone running. */
export const recordedRun = ({ phase, urgency, style, size }: RunningMoment): RunningBody => {
  const sampled = (runner: Runner): number[] => {
    const { track, mean } = cycleOf(runner);
    return sampleTrack(track, phase - Math.floor(phase)).map(
      (v, c) => mean[c] + (v - mean[c]) * size,
    );
  };
  const mixed = (a: number[], b: number[], k: number): number[] =>
    a.map((v, c) => lerp(v, b[c], k));
  let row = urgency < 1 ? mixed(sampled("jogA"), sampled("jogB"), smooth(style)) : [];
  if (urgency > 0) row = urgency < 1 ? mixed(row, sampled("run"), urgency) : sampled("run");
  return {
    pelvis: row.slice(0, 3).map((v) => v / 1000),
    hips: row.slice(3, 6).map((v) => v / 10),
    chest: row.slice(6, 9).map((v) => v / 10),
    gaze: row[9] / 10,
    armL: armOf(row, LEFT_ARM),
    armR: armOf(row, RIGHT_ARM),
  };
};
