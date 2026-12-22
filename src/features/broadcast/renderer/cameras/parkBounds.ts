import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";

import { distanceToWall, WALL } from "../ballpark/layout";

/** Where a camera the viewer flies themselves may go: over the field, inside the walls. */

const LOWEST = 0.6;
const HIGHEST = 38;
/** Dugout rails and roofs reach in from the wall line, so low cameras keep farther off. */
const LOW_MARGIN = 2.3;
const HIGH_MARGIN = 0.8;
/** Room around a person, up to just above head height. */
const PERSONAL_SPACE = 1.2;
const HEAD_HEIGHT = 2.2;

const nearestOnWall = (x: number, z: number): GroundPoint => {
  let best: GroundPoint = [WALL[0].x, WALL[0].z];
  let least = Infinity;
  for (let i = 0; i < WALL.length - 1; i++) {
    const [a, b] = [WALL[i], WALL[i + 1]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const size = dx * dx + dz * dz;
    const t = size ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / size)) : 0;
    const point: GroundPoint = [a.x + dx * t, a.z + dz * t];
    const metres = Math.hypot(x - point[0], z - point[1]);
    if (metres < least) [best, least] = [point, metres];
  }
  return best;
};

/** Slides a ground point along the wall instead of letting it through. */
export const insideWall = ([x, z]: GroundPoint, margin: number): GroundPoint => {
  let at: GroundPoint = [x, z];
  // A corner can push toward its other wall, so settle in a few steps.
  for (let i = 0; i < 4; i++) {
    const signed = distanceToWall(...at);
    if (signed >= margin - 1e-3) return at;
    const wall = nearestOnWall(...at);
    const away: GroundPoint = [at[0] - wall[0], at[1] - wall[1]];
    const metres = Math.hypot(...away);
    // Exactly on the wall there is no direction to go by; home plate is always inward.
    const inward: GroundPoint =
      metres < 1e-6
        ? [-wall[0] / Math.hypot(...wall), -wall[1] / Math.hypot(...wall)]
        : [(away[0] / metres) * Math.sign(signed), (away[1] / metres) * Math.sign(signed)];
    at = [wall[0] + inward[0] * margin, wall[1] + inward[1] * margin];
  }
  return at;
};

const besidePeople = (at: GroundPoint, people: readonly GroundPoint[]): GroundPoint => {
  for (const person of people) {
    const [dx, dz] = [at[0] - person[0], at[1] - person[1]];
    const metres = Math.hypot(dx, dz);
    if (metres >= PERSONAL_SPACE) continue;
    const k = metres < 1e-6 ? 0 : PERSONAL_SPACE / metres;
    at = k ? [person[0] + dx * k, person[1] + dz * k] : [person[0], person[1] + PERSONAL_SPACE];
  }
  return at;
};

export const keepCameraInPark = (
  [x, y, z]: Vec3,
  people: readonly GroundPoint[] = [],
): [number, number, number] => {
  const height = Math.min(HIGHEST, Math.max(LOWEST, y));
  const raised = Math.min(1, Math.max(0, height - 2.8));
  const margin = LOW_MARGIN + (HIGH_MARGIN - LOW_MARGIN) * raised;
  let at: GroundPoint = [x, z];
  if (height < HEAD_HEIGHT) at = besidePeople(at, people);
  at = insideWall(at, margin);
  return [at[0], height, at[1]];
};

/** What the camera turns around: somewhere on or a little above the field. */
export const keepTargetInPark = ([x, y, z]: Vec3): [number, number, number] => {
  const at = insideWall([x, z], 0);
  return [at[0], Math.min(12, Math.max(0, y)), at[1]];
};
