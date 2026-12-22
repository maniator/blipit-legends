import { MOUND_HEIGHT, RUBBER_DISTANCE } from "./geometry";

const FT = 0.3048;

/** The mound's centre is 18 inches in front of the rubber. */
export const MOUND_CENTRE_Z = -(RUBBER_DISTANCE - 1.5 * FT);
export const MOUND_RADIUS = 9 * FT;

/** Height of the playing surface; actors stand on this. */
export const groundHeight = (x: number, z: number): number => {
  const r = Math.hypot(x, z - MOUND_CENTRE_Z);
  // Flat on top around the rubber, then down about an inch per foot to the edge.
  const top = Math.max(0, Math.abs(x) - 0.76, Math.abs(z + RUBBER_DISTANCE) - 0.45);
  const flat = 1 - Math.min(1, top / 0.4);
  const slope = Math.min(1, Math.max(0, (MOUND_RADIUS - r) / 1.95));
  const eased = (k: number): number => k * k * (3 - 2 * k);
  return MOUND_HEIGHT * Math.max(eased(slope), eased(flat));
};
