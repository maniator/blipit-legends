import { penGround } from "./bullpen";
import { MOUND_HEIGHT, RUBBER_DISTANCE } from "./geometry";

const FT = 0.3048;

/** The mound's centre is 18 inches in front of the rubber. */
export const MOUND_CENTRE_Z = -(RUBBER_DISTANCE - 1.5 * FT);
export const MOUND_RADIUS = 9 * FT;

/** Metres over which the flat top runs into the slope. */
const BLEND = 0.6;

/** 0 to 1, starting and ending gently. */
const ease = (k: number): number => {
  const t = Math.min(1, Math.max(0, k));
  return t * t * (3 - 2 * t);
};

/** Height of the playing surface; actors stand on this. */
export const groundHeight = (x: number, z: number): number => {
  const r = Math.hypot(x, z - MOUND_CENTRE_Z);
  // Only the bullpens have mounds of their own.
  if (r > MOUND_RADIUS) return penGround(x, z);
  // Flat on top around the rubber, then down about an inch per foot to the edge.
  const top = Math.max(0, Math.abs(x) - 0.76, Math.abs(z + RUBBER_DISTANCE) - 0.45);
  // The flat part blends into the slope: a step there jolts whoever walks off the mound.
  return MOUND_HEIGHT * Math.max(ease((MOUND_RADIUS - r) / 1.95), ease(1 - top / BLEND));
};
