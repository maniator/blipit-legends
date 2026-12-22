import type { PitchLocation } from "@feat/gameplay/context/index";

import { BALL_RADIUS, type Vec3 } from "./geometry";

/** Height of an athlete whose scale is 1, metres. */
const REFERENCE_HEIGHT = 1.83;
/** Where the zone starts and ends, as shares of the batter's height, as the big leagues measure it. */
const ZONE_BOTTOM = 0.27;
const ZONE_TOP = 0.535;
/** The plate is 17 inches wide, and a ball that only touches the edge of it is a strike. */
const HALF_WIDTH = (17 / 2) * 0.0254 + BALL_RADIUS;
/** A pitch in the dirt still has its middle this far off the ground. */
const LOWEST = BALL_RADIUS * 2;

/**
 * Where a pitch is in the ballpark, in metres. The zone follows the batter: -1 to 1 is from
 * the knees to the chest of the hitter in the box, however tall they are.
 */
export const pitchPoint = ({ x, y }: PitchLocation, heightScale: number, z: number): Vec3 => {
  const height = REFERENCE_HEIGHT * heightScale;
  const middle = ((ZONE_TOP + ZONE_BOTTOM) / 2) * height;
  const half = ((ZONE_TOP - ZONE_BOTTOM) / 2) * height;
  return [x * HALF_WIDTH, Math.max(LOWEST, middle + y * half), z];
};
