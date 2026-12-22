import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, yawToward } from "@feat/broadcast/field/geometry";

import type { PathKey } from "./types";

const KEY_STEP = 0.12;

/** Points along a polyline with its corners rounded; still passes through every corner. */
const roundedRoute = (points: GroundPoint[]): GroundPoint[] => {
  if (points.length < 3) return points;
  const out: GroundPoint[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q, r] = [points[i - 1], points[i], points[i + 1]];
    const cut = Math.min(4, distance(p, q) / 2, distance(q, r) / 2);
    const toward = (a: GroundPoint, b: GroundPoint): GroundPoint => {
      const k = cut / Math.max(1e-6, distance(a, b));
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    const [a, c] = [toward(q, p), toward(q, r)];
    // Control point chosen so the curve passes through the corner: runners touch the bag.
    const ctrl: GroundPoint = [2 * q[0] - (a[0] + c[0]) / 2, 2 * q[1] - (a[1] + c[1]) / 2];
    for (let s = 0; s <= 8; s++) {
      const k = s / 8;
      const w = [(1 - k) ** 2, 2 * k * (1 - k), k * k];
      out.push([
        a[0] * w[0] + ctrl[0] * w[1] + c[0] * w[2],
        a[1] * w[0] + ctrl[1] * w[1] + c[1] * w[2],
      ]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
};

export interface Travel {
  t0: number;
  t1: number;
  /** Speed already carried at the start, m/s. */
  from?: number;
  /** Keep full speed through the end, as through first base or into a slide. */
  carry?: boolean;
}

export interface TravelKeys {
  keys: PathKey[];
  topSpeed: number;
}

/**
 * Path keys along a route: accelerate, hold a cruising speed, ease in. Returns null when there
 * is nowhere to go. Every waypoint is passed; distance along the route never decreases.
 */
export const travel = (
  points: GroundPoint[],
  { t0, t1, from = 0, carry = false }: Travel,
): TravelKeys | null => {
  const route = roundedRoute(points);
  const cumulative = [0];
  for (let i = 1; i < route.length; i++)
    cumulative.push(cumulative[i - 1] + distance(route[i - 1], route[i]));
  const total = cumulative[cumulative.length - 1];
  const span = t1 - t0;
  if (total < 0.05 || span <= 0.02) return null;

  const up = Math.min(0.9, span * 0.35);
  const down = carry ? 0 : Math.min(0.6, span * 0.3);
  const start = Math.min(from, (total / span) * 1.5);
  const top = (total - (start * up) / 2) / (span - up / 2 - down / 2);
  const covered = (s: number): number => {
    if (s < up) return start * s + ((top - start) * s * s) / (2 * up);
    const ramp = ((start + top) * up) / 2;
    if (s <= span - down) return ramp + top * (s - up);
    const left = span - s;
    return total - (top * left * left) / (2 * down);
  };
  const pointAt = (d: number): GroundPoint => {
    let i = 1;
    while (i < route.length - 1 && cumulative[i] < d) i++;
    const len = Math.max(1e-6, cumulative[i] - cumulative[i - 1]);
    const k = Math.min(1, Math.max(0, (d - cumulative[i - 1]) / len));
    const [a, b] = [route[i - 1], route[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const headingAt = (d: number): number =>
    yawToward(pointAt(Math.max(0, d - 0.4)), pointAt(Math.min(total, d + 0.4)));

  const steps = Math.max(2, Math.ceil(span / KEY_STEP));
  const keys: PathKey[] = [];
  for (let i = 1; i <= steps; i++) {
    const s = (span * i) / steps;
    const d = i === steps ? total : covered(s);
    keys.push({ t: t0 + s, at: pointAt(d), yaw: headingAt(d) });
  }
  return { keys, topSpeed: top };
};

export const routeLength = (points: GroundPoint[]): number =>
  points.slice(1).reduce((sum, p, i) => sum + distance(points[i], p), 0);

/** Rotates an actor-frame offset into the world and adds it to a ground point. */
export const offsetBy = (at: GroundPoint, yaw: number, x: number, z: number): GroundPoint => [
  at[0] + x * Math.cos(yaw) + z * Math.sin(yaw),
  at[1] - x * Math.sin(yaw) + z * Math.cos(yaw),
];
