import type { Bag, FieldSpot, GroundSpot } from "../contract";
import { atan2, clamp, cos, hypot } from "../math";

/** Metres between bases. */
export const LEG = 27.432;
const HALF = LEG / Math.sqrt(2);
export const HOME: GroundSpot = [0, 0];
export const BAG_AT: Record<Bag, GroundSpot> = {
  1: [HALF, -HALF],
  2: [0, -2 * HALF],
  3: [-HALF, -HALF],
  4: HOME,
};
export const READY: Record<FieldSpot, GroundSpot> = {
  P: [0, -17.4],
  C: [0, 1.75],
  "1B": [17.5, -24.5],
  "2B": [9.5, -39],
  "3B": [-18.5, -24],
  SS: [-10, -40],
  LF: [-44, -76],
  CF: [0, -98],
  RF: [44, -76],
};

export const distance = (a: GroundSpot, b: GroundSpot): number => hypot(a[0] - b[0], a[1] - b[1]);

/** Where a runner stands after running `along` metres from home around the bases. */
export const onPath = (along: number): GroundSpot => {
  const leg = clamp(Math.floor(along / LEG), 0, 3);
  const part = clamp(along / LEG - leg, 0, 1);
  const from = leg === 0 ? HOME : BAG_AT[leg as Bag];
  const to = BAG_AT[(leg + 1) as Bag];
  return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part];
};
/** True within a centimetre of a bag. */
export const isOnBag = (along: number): boolean => {
  const nearest = Math.round(along / LEG);
  return nearest > 0 && Math.abs(along - nearest * LEG) < 0.01;
};

/** Metres to the fence in a direction: 100 down the lines, 122 to center. */
export const fenceAt = (dir: GroundSpot): number =>
  dir[1] >= 0 ? 100 : 100 + 22 * Math.max(0, cos(2 * atan2(dir[0], -dir[1])));
export const FENCE_HEIGHT = 2.8;
