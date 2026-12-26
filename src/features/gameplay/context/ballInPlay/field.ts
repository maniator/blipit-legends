import type { Point } from "./playMath";
import { cosDeg, distanceBetween, sinDeg } from "./playMath";

/**
 * The ballpark in feet. Home plate is (0, 0), x grows toward first base and y
 * toward center field. The 3D broadcast draws the same fence and starting spots.
 */

export type FieldPosition = "P" | "C" | "1B" | "2B" | "3B" | "SS" | "LF" | "CF" | "RF";

export const FIELD_POSITIONS: readonly FieldPosition[] = [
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

export const isOutfielder = (position: FieldPosition): boolean =>
  position === "LF" || position === "CF" || position === "RF";

/** Bases by number: 1 first, 2 second, 3 third, 4 home. */
export type BaseNumber = 1 | 2 | 3 | 4;

export const BASES: Record<BaseNumber, Point> = {
  1: { x: 63.64, y: 63.64 },
  2: { x: 0, y: 127.28 },
  3: { x: -63.64, y: 63.64 },
  4: { x: 0, y: 0 },
};

export const WALL_HEIGHT_FT = 8.5;

const WARNING_TRACK_FT = 15;
const FOUL_LINE_DEGREES = 45;

/** Distance to the fence: 400 ft to center (0°), 330 ft down either line (±45°). */
export const fenceDistance = (angle: number): number => {
  const share = angle / FOUL_LINE_DEGREES;
  return 400 - 70 * share * share;
};

/** The point `distance` feet from home plate at a spray angle (0 center, + right field). */
export const pointAt = (angle: number, distance: number): Point => ({
  x: sinDeg(angle) * distance,
  y: cosDeg(angle) * distance,
});

export const isWarningTrack = (angle: number, distance: number): boolean =>
  distance >= fenceDistance(angle) - WARNING_TRACK_FT;

/** Where a spray angle points, for the play-by-play. */
export const fieldDirection = (
  angle: number,
): "left" | "left-center" | "center" | "right-center" | "right" => {
  if (angle < -27) return "left";
  if (angle < -10) return "left-center";
  if (angle <= 10) return "center";
  if (angle <= 27) return "right-center";
  return "right";
};

const STARTING_SPOTS: Record<FieldPosition, Point> = {
  P: { x: 0, y: 56 },
  C: { x: 0, y: -3 },
  "1B": { x: 57.4, y: 84 },
  "2B": { x: 33, y: 134 },
  "3B": { x: -60.7, y: 84 },
  SS: { x: -34, y: 136 },
  LF: { x: -134, y: 262 },
  CF: { x: 0, y: 316 },
  RF: { x: 134, y: 262 },
};

/** Closer to second base, giving up range to turn two. */
const DOUBLE_PLAY_SPOTS: Partial<Record<FieldPosition, Point>> = {
  "2B": { x: 28, y: 126 },
  SS: { x: -29, y: 128 },
};

/** Three infielders on the right side for a left-handed pull hitter. */
const SHIFT_AGAINST_LEFTY: Partial<Record<FieldPosition, Point>> = {
  "1B": { x: 60, y: 92 },
  "2B": { x: 47, y: 146 },
  SS: { x: 10, y: 142 },
  "3B": { x: -30, y: 122 },
};

/** The mirror image, except that the first baseman has to stay near the bag. */
const SHIFT_AGAINST_RIGHTY: Partial<Record<FieldPosition, Point>> = {
  "1B": { x: 46, y: 96 },
  "2B": { x: -8, y: 142 },
  SS: { x: -43, y: 138 },
  "3B": { x: -65, y: 90 },
};

export interface StartingSpotOptions {
  batterSide: "R" | "L";
  shift: boolean;
  outs: number;
  runnerOnFirst: boolean;
  runnerOnSecond: boolean;
}

export const startingSpot = (
  position: FieldPosition,
  { batterSide, shift, outs, runnerOnFirst, runnerOnSecond }: StartingSpotOptions,
): Point => {
  const holdingRunner = position === "1B" && runnerOnFirst && !runnerOnSecond;
  if (holdingRunner) return { x: 58, y: 72 };
  if (shift) {
    const shifted = (batterSide === "L" ? SHIFT_AGAINST_LEFTY : SHIFT_AGAINST_RIGHTY)[position];
    if (shifted) return shifted;
  }
  if (runnerOnFirst && outs < 2) {
    const atDepth = DOUBLE_PLAY_SPOTS[position];
    if (atDepth) return atDepth;
  }
  return STARTING_SPOTS[position];
};

export const distanceToBase = (from: Point, base: BaseNumber): number =>
  distanceBetween(from, BASES[base]);
