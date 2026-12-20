import type { Vec3 } from "./types";

/** Meters. From home looking toward center (+Z), the catcher's right is -X. */
export const HOME: Vec3 = [0, 0, 0];
export const PLATE_HEIGHT = 0.063;
/** Base sides follow the foul line. A shoe on the pad rests above dirt. */
export const BAG_SIZE = 0.457;
export const BAG_TOP = 0.1125;
// During a force at first, keep the route root over the pad. The rig
// shifts the pelvis between the planted heel and the glove-side stride.
export const FIRST_REACH = 1.196;
export const FORCE_REACH = 0.325;
export const FIRST_PLANT = 0.29;
export const FIRST_SHIFT = 0.329;
export const BOX_CENTER = 0.93;
export const BOX_DIRT = 0.041;
export const BOX_CHALK = 0.049;
export const BOX_HALF_WIDTH = 0.61;
export const BOX_EDGE = BOX_CENTER + BOX_HALF_WIDTH;
export const MOUND: Vec3 = [0, 0.25, 18.44];
export const MOUND_TOP = 0.8;
export const MOUND_RADIUS = 2.75;
export const INFIELD_HEIGHT = 0.027;

/** Radial cross-section used to build the clay and place each cleat.
 * The outside edge of the clay tucks just beneath the infield grass. */
export function moundClay(radius: number) {
  const t = clamp01((radius - MOUND_TOP) / (MOUND_RADIUS - MOUND_TOP));
  const edge = INFIELD_HEIGHT - 0.002;
  return edge + (MOUND[1] - edge) * Math.cos(t * Math.PI * 0.5);
}

/** Stay on the grass for the whole last stride before easing back to
 * the level-field coordinates used by the other defensive routes. */
export function moundHeight(x: number, z: number) {
  const radius = Math.hypot(x - MOUND[0], z - MOUND[2]);
  if (radius < MOUND_RADIUS) return Math.max(INFIELD_HEIGHT, moundClay(radius));
  const stride = 3.05;
  const t = clamp01(radius - MOUND_RADIUS - stride);
  return INFIELD_HEIGHT * (1 - t * t * (3 - 2 * t));
}

const CORNER = 27.432 / Math.SQRT2;
export const BASES: Vec3[] = [
  HOME,
  [-CORNER, 0, CORNER],
  [0, 0, 2 * CORNER],
  [CORNER, 0, CORNER],
  HOME,
];

export const DEFENSE: Record<string, Vec3> = {
  C: [0, 0, -1.45],
  "1B": [-20, 0, 24],
  "2B": [-12, 0, 34],
  "3B": [20, 0, 24],
  SS: [12, 0, 34],
  LF: [45, 0, 66],
  CF: [0, 0, 86],
  RF: [-45, 0, 66],
};

export const clamp01 = (value: number): number => Math.max(0, Math.min(value, 1));

export function relative(from: Vec3, heading: number, { left = 0, height = 0, forward = 0 }): Vec3 {
  const s = Math.sin(heading),
    c = Math.cos(heading);
  return [from[0] + c * left + s * forward, height, from[2] - s * left + c * forward];
}

/** The fast part of the throw runs through the release marker. Use
 * matched tangents there so the hand never parks on the launch point. */
export function throwArc(t: number, [a, b, c, d]: [Vec3, Vec3, Vec3, Vec3]): Vec3 {
  const mid = interpolate(b, c, t);
  return interpolate(
    interpolate(interpolate(a, b, t), mid, t),
    interpolate(mid, interpolate(c, d, t), t),
    t,
  );
}

export function waypoint(p: number, keys: readonly [number, Vec3][]): Vec3 {
  for (let i = 1; i < keys.length; i++) {
    const [end, to] = keys[i];
    if (p <= end) {
      const [start, from] = keys[i - 1];
      const t = clamp01((p - start) / (end - start));
      return interpolate(from, to, t * t * (3 - 2 * t));
    }
  }
  return keys[keys.length - 1][1];
}
export const headingTo = (from: Vec3, to: Vec3): number =>
  Math.atan2(to[0] - from[0], to[2] - from[2]);

/** Linear interpolation in world space. */
export const interpolate = (from: Vec3, to: Vec3, progress: number): Vec3 => {
  const t = clamp01(progress);
  return [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ];
};

export const distanceXZ = (from: Vec3, to: Vec3): number =>
  Math.hypot(from[0] - to[0], from[2] - to[2]);
