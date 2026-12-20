import type { Vec3 } from "./types";

// Along a foul line from home, then perpendicular into foul territory, in metres.
export const bullpenScreen = { start: 33.9, end: 57.05, edge: 1.88 } as const;

/** Minimum inward lane from the dugout toward the field. Project the padded
 * near corner onto the straight route, then divide by the lateral weight
 * routePoint uses there. Negative means the outer lane has room too. */
export function screenLane(gate: Vec3, field: Vec3) {
  const side = Math.sign(gate[0]);
  if (field[0] * side < 0) return -Infinity;
  const along = bullpenScreen.start - 0.58;
  const outside = bullpenScreen.edge - 0.58;
  const x = side * (along + outside) * Math.SQRT1_2 - gate[0];
  const z = (along - outside) * Math.SQRT1_2 - gate[2];
  const dx = field[0] - gate[0],
    dz = field[2] - gate[2];
  const squared = dx * dx + dz * dz;
  const t = (dx * x + dz * z) / squared;
  if (!(t > 0 && t < 1)) return -Infinity;
  return (side * (dx * z - dz * x)) / (Math.sqrt(squared) * Math.sin(t * Math.PI));
}
