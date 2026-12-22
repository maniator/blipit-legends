import type { ArmKey } from "../clip";
import type { Keys } from "../tracks";
import { DEG, lerp } from "../vec";
import type { ClipBuilder } from "./shared";
import { BALL_LOOK, key, READY, readyArmL, readyArmR } from "./shared";

/**
 * Metres of one push, step and close. Two recorded men guarding (Carnegie Mellon, 78_26 and 102_25)
 * never spread their feet more than 1.25 m, and leave the ground for a moment as they switch.
 */
const CLOSE = 0.62;
/** What it takes to cover some ground and settle, seconds: someone sliding is no sprinter. */
export const slideSeconds = (metres: number): number => 0.36 + metres * 0.36;

type Row = readonly number[];

/**
 * Low side steps from the ready stance back into it, as recorded of people guarding: the far leg
 * pushes, the near foot steps out, the far one closes without crossing. The hips stay down and the
 * chest square to the ball; the body drops as the feet spread and leans against the stop.
 */
export const fieldShuffle: ClipBuilder = ({ slide }) => {
  const { x: dx, z: dz, yaw, seconds: end } = slide ?? { x: -1, z: 0, yaw: 0, seconds: 0.72 };
  const metres = Math.hypot(dx, dz);
  const closes = Math.max(1, Math.round(metres / CLOSE));
  const side = dx < 0 ? -1 : 1;
  /** Share of the way the body has come: pushes off, glides, brakes. */
  const way = (s: number): number => s - (0.75 * Math.sin(2 * Math.PI * s)) / (2 * Math.PI);

  /** A place in the ready stance after `share` of the way, `closed` bringing the feet together. */
  const stood = (row: Row, share: number, closed = 0): number[] => {
    const turn = yaw * share;
    const wide = row[0] * (1 - closed);
    return [
      wide * Math.cos(turn) + row[2] * Math.sin(turn) + dx * share,
      row[1],
      row[2] * Math.cos(turn) - wide * Math.sin(turn) + dz * share,
    ];
  };
  const planted = (row: Row, share: number, closed = 0): number[] => [
    ...stood(row, share, closed),
    row[3] + (yaw * share) / DEG,
    row[4],
  ];
  /** Off the ground: past the middle, low, the heel up behind the toe. */
  const swung = (a: Row, b: Row): number[] => [
    lerp(a[0], b[0], 0.55),
    0.07,
    lerp(a[2], b[2], 0.55),
    lerp(a[3], b[3], 0.5),
    12,
  ];

  const near: number[][] = [];
  const far: number[][] = [];
  const pelvis: number[][] = [];
  const hips: number[][] = [];
  const chest: number[][] = [];
  const nearFoot = side < 0 ? READY.footR : READY.footL;
  const farFoot = side < 0 ? READY.footL : READY.footR;
  let [nearAt, farAt] = [planted(nearFoot, 0), planted(farFoot, 0)];
  near.push([0, ...nearAt]);
  far.push([0, ...farAt]);
  for (let i = 0; i < closes; i += 1) {
    const t = (k: number): number => ((i + k) / closes) * end;
    const last = i === closes - 1;
    const share = (i + 1) / closes;
    const nearTo = planted(nearFoot, share);
    // Between two steps the feet come nearly together; at the end they stop shoulder-wide.
    const farTo = planted(farFoot, share, last ? 0 : 0.55);
    near.push([t(0.04), ...nearAt], [t(0.27), ...swung(nearAt, nearTo)], [t(0.5), ...nearTo]);
    far.push(
      [t(0.24), ...farAt],
      [t(0.36), ...farAt.slice(0, 4), 26],
      [t(0.62), ...swung(farAt, farTo)],
      [t(last ? 0.88 : 0.94), ...farTo],
    );
    nearAt = nearTo;
    farAt = farTo;
  }
  const steps = closes * 8;
  for (let n = 0; n <= steps; n += 1) {
    const s = n / steps;
    const t = s * end;
    const beat = (s * closes) % 1;
    const share = way(s);
    const [x, , z] = stood(READY.pelvis, share);
    // Lowest as the near foot lands, highest as the far one passes under.
    const ends = Math.min(1, Math.min(s, 1 - s) * 5);
    const bob = -Math.sin(2 * Math.PI * (beat - 0.12));
    pelvis.push([t, x, READY.pelvis[1] - 0.02 * ends + 0.035 * bob * ends, z]);
    const lean = -side * 7 * Math.sin(2 * Math.PI * s);
    const open = side * 14 * ends;
    hips.push([t, READY.hips[0] + open + (yaw * share) / DEG, READY.hips[1] + 3 * ends, lean]);
    chest.push([t, READY.chest[0] - open * 0.8, READY.chest[1] + 4 * ends, -lean * 0.4]);
  }
  const arms = (goal: ArmKey[1]): readonly ArmKey[] => [[0, goal]];
  const [footL, footR]: [Keys, Keys] = side < 0 ? [far, near] : [near, far];
  return {
    duration: end,
    loop: false,
    markers: {},
    exit: { x: dx, z: dz, yaw },
    pelvis,
    hips,
    chest,
    look: [key(0, BALL_LOOK), [end, BALL_LOOK[0] + dx, BALL_LOOK[1], BALL_LOOK[2] + dz]],
    armL: arms(readyArmL),
    armR: arms(readyArmR),
    footL,
    footR,
  };
};
