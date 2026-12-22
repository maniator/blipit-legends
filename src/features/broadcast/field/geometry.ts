/**
 * Regulation field geometry in metres.
 *
 * World axes: origin at the back point of home plate, +x toward first base side, -z toward
 * center field, +y up. A yaw of 0 faces +z (toward the backstop); `yawToward` gives the yaw
 * that points from one spot to another.
 */
export type Vec3 = readonly [x: number, y: number, z: number];
export type GroundPoint = readonly [x: number, z: number];

const FT = 0.3048;
const BASE_PATH = 90 * FT;
const HALF_DIAGONAL = BASE_PATH / Math.SQRT2;

export const MOUND_HEIGHT = 10 * 0.0254;
export const RUBBER_DISTANCE = 60.5 * FT;
export const BALL_RADIUS = 0.0368;
export const GRAVITY = 9.81;

export const HOME: GroundPoint = [0, 0];
export const FIRST: GroundPoint = [HALF_DIAGONAL, -HALF_DIAGONAL];
export const SECOND: GroundPoint = [0, -2 * HALF_DIAGONAL];
export const THIRD: GroundPoint = [-HALF_DIAGONAL, -HALF_DIAGONAL];
export const RUBBER: GroundPoint = [0, -RUBBER_DISTANCE];

/** First, second, third — indexed like `State.baseLayout`. */
export const BASES: readonly [GroundPoint, GroundPoint, GroundPoint] = [FIRST, SECOND, THIRD];

export type DefensivePosition = "P" | "C" | "1B" | "2B" | "3B" | "SS" | "LF" | "CF" | "RF";
export const DEFENSIVE_POSITIONS: readonly DefensivePosition[] = [
  "P",
  "C",
  "1B",
  "2B",
  "3B",
  "SS",
  "LF",
  "CF",
  "RF",
];

/** Straight-away ready spots. */
export const FIELDER_SPOTS: Record<DefensivePosition, GroundPoint> = {
  P: RUBBER,
  C: [0, 1.75],
  "1B": [17.5, -24.5],
  "2B": [9.5, -39],
  "3B": [-18.5, -24],
  SS: [-10, -40],
  LF: [-44, -76],
  CF: [0, -98],
  RF: [44, -76],
};

/**
 * Between pitches: behind the corner infielders in foul ground, where nobody running through first ends up, and
 * beyond second.
 */
export const UMPIRE_SPOTS: Record<"plate" | "first" | "second" | "third", GroundPoint> = {
  plate: [0.25, 2.7],
  first: [26.2, -21.6],
  second: [4, -47.5],
  third: [-26.2, -21.6],
};

/** Center of the batter's box; a right-handed batter stands on the third-base side. */
export const batterSpot = (bats: "L" | "R"): GroundPoint => [bats === "R" ? -0.95 : 0.95, -0.2];

/** Middle of a base coach's box, in foul ground just short of the bag. */
export const coachSpot = (base: "first" | "third"): GroundPoint =>
  base === "first" ? [20.6, -13.8] : [-20.6, -13.8];

/** Home team uses the first-base dugout. */
export const dugoutSpot = (team: 0 | 1): GroundPoint => (team === 1 ? [23, 2] : [-23, 2]);

/**
 * The openings at either end of the dugout rail: a step in front of it, a step behind it, and the
 * way along the dugout from there toward its middle.
 */
export const dugoutDoor = (
  team: 0 | 1,
  door: "plate" | "outfield",
): { outside: GroundPoint; inside: GroundPoint; along: GroundPoint } => {
  const side = team === 1 ? 1 : -1;
  const [x, z] = door === "plate" ? [17.53, 6.2] : [27.24, -3.8];
  const along = door === "plate" ? 1 : -1;
  return {
    outside: [side * (x - 0.62), z - 0.65],
    inside: [side * (x + 0.75), z + 0.8],
    along: [side * along * 0.7, along * -0.72],
  };
};

/**
 * The way to the clubhouse: a doorway in the back wall at either end of the dugout. From the free
 * floor in front of it to behind the wall, where nobody can see anyone.
 */
export const dugoutTunnel = (
  team: 0 | 1,
  door: "plate" | "outfield",
): { before: GroundPoint; hidden: GroundPoint } => {
  const side = team === 1 ? 1 : -1;
  const [near, far] =
    door === "plate"
      ? ([[19.11, 9.31], [20.06, 10.2]] as const)
      : ([[30.32, -2.28], [31.27, -1.39]] as const); // prettier-ignore
  return { before: [side * near[0], near[1]], hidden: [side * far[0], far[1]] };
};

/** A place on the dugout bench or at its rail; `seat` counts metres from the middle. */
export const benchSpot = (
  team: 0 | 1,
  { seat, standing }: { seat: number; standing: boolean },
): { at: GroundPoint; yaw: number } => {
  const side = team === 1 ? 1 : -1;
  const [x, z] = standing ? [22.7, 1.55] : [24.68, 3.43];
  return {
    at: [side * (x + seat * Math.SQRT1_2), z - seat * Math.SQRT1_2],
    yaw: side * -0.75 * Math.PI,
  };
};
export const onDeckSpot = (team: 0 | 1): GroundPoint => (team === 1 ? [11.3, 4] : [-11.3, 4]);
export const bullpenSpot = (team: 0 | 1): GroundPoint => (team === 1 ? [58, -98] : [-58, -98]);

/** Fence distance by spray angle in radians (0 = center, ±π/4 = foul lines). */
export const fenceDistance = (angle: number): number => {
  const k = Math.min(1, Math.abs(angle) / (Math.PI / 4));
  return (400 - 70 * k * k) * FT;
};
export const FENCE_HEIGHT = 2.6;

export const distance = (a: GroundPoint, b: GroundPoint): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

export const yawToward = (from: GroundPoint, to: GroundPoint): number =>
  Math.atan2(to[0] - from[0], to[1] - from[1]);
