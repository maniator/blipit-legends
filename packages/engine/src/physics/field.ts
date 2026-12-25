import type { Bag, FieldSpot, GroundSpot } from "../contract";
import { atan2, clamp, hypot, PI } from "../math";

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
  P: [0, -17.1],
  C: [0, 1.75],
  "1B": [19, -27.5],
  "2B": [11, -43.4],
  "3B": [-20.6, -28.2],
  SS: [-11.3, -43.4],
  LF: [-39.8, -77.9],
  CF: [0, -93.5],
  RF: [39.8, -77.9],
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

/** Metres to the fence, by degrees from center: 122 to center and 100.6 down the lines. */
export const fenceDistance = (degrees: number): number => {
  const share = Math.min(1, Math.abs(degrees) / 45);
  return 121.92 - 21.336 * share * share;
};
export const FENCE_HEIGHT = 2.6;
/** The low wall in front of the seats beside the field. */
const RAIL_HEIGHT = 1.1;
/** That wall as metres up the foul line and metres outside it, from the pole to the plate. */
const FOUL_WALL: readonly (readonly [up: number, out: number])[] = [
  [99.6, 5],
  [92, 5.8],
  [75, 8.6],
  [55, 12.4],
  [38, 16],
  [27, 18.1],
  [15, 18.5],
  [5, 18.5],
];
const BACKSTOP = 18.5;

/** Degrees from center field, positive toward first base. */
export const sprayOf = ([x, z]: GroundSpot): number => (atan2(x, -z) * 180) / PI;
/** Between the foul lines, or on one of them. */
export const isFair = ([x, z]: GroundSpot): boolean => -z >= Math.abs(x);

/** Metres left to the wall around the field, below zero for a spot behind it. */
export const roomAt = (spot: GroundSpot): number => {
  const [x, z] = spot;
  if (isFair(spot)) return fenceDistance(sprayOf(spot)) - hypot(x, z);
  const up = (Math.abs(x) - z) * Math.SQRT1_2;
  const out = (Math.abs(x) + z) * Math.SQRT1_2;
  if (up < 5) return BACKSTOP - hypot(x, z);
  const next = FOUL_WALL.findIndex(([far]) => far <= up);
  if (next <= 0) return Math.min(FOUL_WALL[0]![1] - out, fenceDistance(45) - hypot(x, z));
  const [far, wide] = FOUL_WALL[next - 1]!;
  const [near, wider] = FOUL_WALL[next]!;
  return wide + ((far - up) / (far - near)) * (wider - wide) - out;
};
/** How high the wall is where a ball crosses it. */
export const wallHeight = (spot: GroundSpot): number => (isFair(spot) ? FENCE_HEIGHT : RAIL_HEIGHT);

/** Unit direction straight into the wall nearest to a spot. */
export const intoWall = ([x, z]: GroundSpot): GroundSpot => {
  const dx = roomAt([x - 0.05, z]) - roomAt([x + 0.05, z]);
  const dz = roomAt([x, z - 0.05]) - roomAt([x, z + 0.05]);
  const length = hypot(dx, dz);
  return length > 0 ? [dx / length, dz / length] : [0, -1];
};

/** Metres from the fence at which someone with their back to it can climb it. */
const AT_THE_FENCE = 1.4;
/** Is this right in front of the fence, where a foot against it helps a leap? */
export const isAtFence = (spot: GroundSpot): boolean =>
  isFair(spot) && hypot(...spot) > SURELY_IN - AT_THE_FENCE && roomAt(spot) < AT_THE_FENCE;

/** No fence is this near, so most spots need no look at the wall. */
const SURELY_IN = 100;
export const isSurelyIn = (x: number, z: number): boolean =>
  -z >= Math.abs(x) && x * x + z * z < SURELY_IN * SURELY_IN;
/** The nearest place inside the wall, with room for a person. */
export const insidePark = (spot: GroundSpot): GroundSpot => {
  if (isSurelyIn(spot[0], spot[1])) return spot;
  const over = 0.4 - roomAt(spot);
  if (over <= 0) return spot;
  const [nx, nz] = intoWall(spot);
  return [spot[0] - nx * over, spot[1] - nz * over];
};
