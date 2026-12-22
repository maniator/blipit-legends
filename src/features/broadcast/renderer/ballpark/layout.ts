import {
  dugoutSpot,
  FENCE_HEIGHT,
  fenceDistance,
  type GroundPoint,
} from "@feat/broadcast/field/geometry";

/**
 * Where the walls and stands are, in the field's coordinates and with no rendering.
 *
 * Everything outside the field hangs off one closed wall line. A place in the stands is a
 * distance along that line plus an offset outward from it.
 */

export interface WallSample {
  /** Running position along the wall. */
  u: number;
  x: number;
  z: number;
  /** Outward unit normal. */
  nx: number;
  nz: number;
}

const DIAGONAL = Math.SQRT1_2;
/** Foul-side wall as (distance up the line, distance outside the line), pole to backstop. */
const FOUL_WALL: readonly (readonly [number, number])[] = [
  [99.6, 5],
  [92, 5.8],
  [75, 8.6],
  [55, 12.4],
  [38, 16],
  [27, 18.1],
  [15, 18.5],
  [5, 18.5],
];
export const BACKSTOP_RADIUS = 18.5;
export const LOW_WALL_HEIGHT = 1.1;
export const WARNING_TRACK_WIDTH = 4.6;

/** Angle from straightaway center, positive toward first base. */
export const angleOf = (x: number, z: number): number => Math.atan2(x, -z);

const rightSide = (): GroundPoint[] => {
  const points: GroundPoint[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * (Math.PI / 4);
    const r = fenceDistance(a);
    points.push([Math.sin(a) * r, -Math.cos(a) * r]);
  }
  FOUL_WALL.forEach(([s, d], i) => {
    const next = FOUL_WALL[i + 1];
    const steps = next ? Math.max(1, Math.round(Math.hypot(next[0] - s, next[1] - d) / 3)) : 1;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const along = next ? s + (next[0] - s) * t : s;
      const out = next ? d + (next[1] - d) * t : d;
      points.push([(along + out) * DIAGONAL, (out - along) * DIAGONAL]);
    }
  });
  for (let i = 0; i <= 14; i++) {
    const a = (Math.PI * 3) / 4 + (i / 14) * (Math.PI / 4);
    points.push([Math.sin(a) * BACKSTOP_RADIUS, -Math.cos(a) * BACKSTOP_RADIUS]);
  }
  return points;
};

const buildWall = (): WallSample[] => {
  const right = rightSide();
  const left = right
    .slice(1, -1)
    .reverse()
    .map(([x, z]): GroundPoint => [-x, z]);
  const loop = [...right, ...left];
  const count = loop.length;
  const edge = loop.map(([x, z], i) => {
    const [bx, bz] = loop[(i + 1) % count] as GroundPoint;
    const length = Math.hypot(bx - x, bz - z);
    return { nx: (bz - z) / length, nz: -(bx - x) / length, length };
  });
  const samples: WallSample[] = [];
  let u = 0;
  for (let i = 0; i <= count; i++) {
    const [x, z] = loop[i % count] as GroundPoint;
    const before = edge[(i - 1 + count) % count]!;
    const after = edge[i % count]!;
    const turn = Math.atan2(
      before.nx * after.nz - before.nz * after.nx,
      before.nx * after.nx + before.nz * after.nz,
    );
    // A sharp corner becomes a fan of normals, so the stands wrap around it.
    const fan = Math.abs(turn) > 0.35 ? 6 : 0;
    for (let k = 0; k <= fan; k++) {
      const a = Math.atan2(before.nz, before.nx) + turn * (fan ? k / fan : 0.5);
      samples.push({ u, x, z, nx: Math.cos(a), nz: Math.sin(a) });
      if (k < fan) u += Math.abs(turn / fan) * 10;
    }
    if (i < count) u += after.length;
  }
  return samples;
};

export const WALL: readonly WallSample[] = buildWall();
export const WALL_LENGTH = (WALL[WALL.length - 1] as WallSample).u;

/** Wall point at a running position; wraps around the park. */
export const wallAt = (u: number): WallSample => {
  const at = ((u % WALL_LENGTH) + WALL_LENGTH) % WALL_LENGTH;
  let low = 0;
  let high = WALL.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if ((WALL[mid] as WallSample).u <= at) low = mid;
    else high = mid;
  }
  const a = WALL[low] as WallSample;
  const b = WALL[high] as WallSample;
  const t = b.u > a.u ? (at - a.u) / (b.u - a.u) : 0;
  const nx = a.nx + (b.nx - a.nx) * t;
  const nz = a.nz + (b.nz - a.nz) * t;
  const size = Math.hypot(nx, nz) || 1;
  return { u, x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: nx / size, nz: nz / size };
};

/** Running position of the fence at an angle from center field, within fair territory. */
export const fenceAt = (angle: number): number => {
  const target = Math.abs(angle);
  let previous = WALL[0] as WallSample;
  for (const sample of WALL) {
    const a = angleOf(sample.x, sample.z);
    if (a >= target) {
      const from = angleOf(previous.x, previous.z);
      const t = a > from ? (target - from) / (a - from) : 0;
      const u = previous.u + (sample.u - previous.u) * t;
      return angle >= 0 ? u : WALL_LENGTH - u;
    }
    previous = sample;
  }
  return 0;
};

/** Evenly spaced stops from `from` to `to`, inclusive, no farther apart than `step`. */
export const stops = (from: number, to: number, step: number): number[] => {
  const n = Math.max(1, Math.ceil((to - from) / step));
  return Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n);
};

export const offsetPoint = (u: number, out: number): GroundPoint => {
  const w = wallAt(u);
  return [w.x + w.nx * out, w.z + w.nz * out];
};

/** Signed distance from the wall, positive on the field. Good to a few centimetres. */
export const distanceToWall = (x: number, z: number): number => {
  let best = Infinity;
  let inside = false;
  for (let i = 0; i < WALL.length - 1; i++) {
    const a = WALL[i] as WallSample;
    const b = WALL[i + 1] as WallSample;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const size = dx * dx + dz * dz;
    if (size === 0) continue;
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / size));
    best = Math.min(best, Math.hypot(x - a.x - dx * t, z - a.z - dz * t));
    if (a.z > z !== b.z > z && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside ? best : -best;
};

/** The dark wall behind center field: half its angle, metres behind the fence, and its top. */
export const BATTERS_EYE = { half: 0.19, out: 14, top: 13 };

export const HOME_PLATE_U = ((): number => {
  const back = WALL.reduce((a, b) => (b.z > a.z ? b : a));
  return back.u;
})();

/** Dugout extents along the wall, centred on each team's dugout spot. */
export const DUGOUT = { length: 17, front: -1.7, back: 2.3, roof: 2.45 } as const;
export const dugoutCentre = (team: 0 | 1): number => {
  const [x, z] = dugoutSpot(team);
  return WALL.reduce((a, b) =>
    Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a,
  ).u;
};

/** The net behind the plate reaches a little past the far end of each dugout. */
export const NET = {
  from: dugoutCentre(1) - DUGOUT.length / 2 - 6,
  to: dugoutCentre(0) + DUGOUT.length / 2 + 6,
};

/**
 * Bullpens sit behind the outfield wall in both power alleys. The wall at their back is low enough
 * for the seats behind it to look in over it.
 */
export const BULLPEN = { from: 0.44, to: 0.66, depth: 8.4, back: 2.3 } as const;

export const wallHeightAt = (u: number): number =>
  u <= fenceAt(Math.PI / 4) + 12 || u >= fenceAt(-Math.PI / 4) - 12
    ? FENCE_HEIGHT
    : LOW_WALL_HEIGHT;
