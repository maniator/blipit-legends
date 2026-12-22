import type { PitchLocation } from "@feat/gameplay/context/index";

import { BALL_RADIUS, type Vec3 } from "./geometry";

/** Height of an athlete whose scale is 1, metres. */
const REFERENCE_HEIGHT = 1.83;
/**
 * Where the zone starts and ends, as shares of the batter's height: the big leagues' own numbers
 * since 2026. For a hitter of six feet that is 17 inches wide and 19 inches tall.
 */
const ZONE_BOTTOM = 0.27;
const ZONE_TOP = 0.535;
/** The plate is 17 inches wide, and a ball that only touches the edge of it is a strike. */
const HALF_WIDTH = (17 / 2) * 0.0254 + BALL_RADIUS;
/** Depth of the contact plane, just in front of the plate. */
export const CONTACT_Z = -0.5;
/** A pitch in the dirt still has its middle this far off the ground. */
const LOWEST = BALL_RADIUS * 2;

/**
 * Where a pitch is in the ballpark, in metres. The zone follows the batter: -1 to 1 is from
 * the knees to the chest of the hitter in the box, however tall they are.
 */
export const pitchPoint = ({ x, y }: PitchLocation, heightScale: number, z: number): Vec3 => {
  const height = REFERENCE_HEIGHT * heightScale;
  const middle = ((ZONE_TOP + ZONE_BOTTOM) / 2) * height;
  // Touching the top or the bottom is enough as well.
  const half = ((ZONE_TOP - ZONE_BOTTOM) / 2) * height + BALL_RADIUS;
  return [x * HALF_WIDTH, Math.max(LOWEST, middle + y * half), z];
};

/** The strike zone as television draws it, in metres. */
export interface ZoneBox {
  left: number;
  right: number;
  bottom: number;
  top: number;
  z: number;
}

/**
 * The box to draw for a hitter. A strike only has to touch it, so it is a ball's radius smaller all
 * round than the zone the engine measures the middle of the ball against.
 */
export const zoneBox = (heightScale: number): ZoneBox => {
  const [right, top, z] = pitchPoint({ x: 1, y: 1 }, heightScale, CONTACT_Z);
  const [left, bottom] = pitchPoint({ x: -1, y: -1 }, heightScale, CONTACT_Z);
  return {
    left: left + BALL_RADIUS,
    right: right - BALL_RADIUS,
    bottom: bottom + BALL_RADIUS,
    top: top - BALL_RADIUS,
    z,
  };
};
