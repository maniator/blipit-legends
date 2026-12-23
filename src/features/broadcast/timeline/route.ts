import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { PathKey } from "@blipit/scene3d/timeline/types";

/** Seconds between keys at a steady speed, and while it changes. */
const KEY_STEP = 0.12;
const FINE_STEP = 0.04;

/** Radius of a turn at full speed, metres. Tighter than this and nobody could lean into it. */
const TURN_RADIUS = 6;
/** Bends smaller than this, radians, are simply run through. */
const STRAIGHT_ON = 0.12;

/** How hard someone who has been running slows down, m/s²: a hard stop, but one people make. */
const PULLS_UP = 5;
/** Seconds within which anybody comes to a stop. */
const QUICKEST_STOP = 0.6;
/** Metres a second that nobody runs only to make room for a gentle stop. */
const FASTEST = 8.5;

/** A waypoint, or the circle someone turns on to pass it. `radius` is positive in one sense. */
interface Turn {
  centre: GroundPoint;
  radius: number;
}

const turnAt = (p: GroundPoint, q: GroundPoint, r: GroundPoint): Turn => {
  const [before, after] = [distance(p, q), distance(q, r)];
  if (Math.min(before, after) < 1e-3) return { centre: q, radius: 0 };
  const [ix, iz] = [(q[0] - p[0]) / before, (q[1] - p[1]) / before];
  const [ox, oz] = [(r[0] - q[0]) / after, (r[1] - q[1]) / after];
  const bend = Math.atan2(ix * oz - iz * ox, ix * ox + iz * oz);
  if (Math.abs(bend) < STRAIGHT_ON) return { centre: q, radius: 0 };
  // The circle has to clear both neighbours, and a near reversal gets a tight one.
  const half = (Math.PI - Math.abs(bend)) / 2;
  const near = Math.min(before, after);
  const room = Math.min(0.6 * Math.tan(half), 0.45 / Math.cos(half));
  const radius = Math.min(TURN_RADIUS, near * room);
  const [nx, nz] = [ox - ix, oz - iz];
  const k = radius / Math.hypot(nx, nz);
  return { centre: [q[0] + nx * k, q[1] + nz * k], radius: radius * Math.sign(bend) };
};

/** Direction of the straight stretch that leaves one turn and runs into the next. */
const straightBetween = (a: Turn, b: Turn): number => {
  const [dx, dz] = [b.centre[0] - a.centre[0], b.centre[1] - a.centre[1]];
  const across = (b.radius - a.radius) / Math.max(1e-6, Math.hypot(dx, dz));
  return Math.atan2(dz, dx) - Math.asin(Math.min(1, Math.max(-1, across)));
};

const onTurn = ({ centre, radius }: Turn, direction: number): GroundPoint => [
  centre[0] + radius * Math.sin(direction),
  centre[1] - radius * Math.cos(direction),
];

interface Route {
  points: GroundPoint[];
  /** Where each waypoint is among the points. */
  stops: number[];
}

/**
 * The way people run round corners: they swing out early, then turn on one wide curve that goes
 * right over each corner. Runners touch the bag in the middle of the turn.
 */
const roundedRoute = (corners: GroundPoint[]): Route => {
  const last = corners.length - 1;
  const turns = corners.map(
    (q, i): Turn =>
      i === 0 || i === last ? { centre: q, radius: 0 } : turnAt(corners[i - 1], q, corners[i + 1]),
  );
  const headings = turns.slice(1).map((turn, i) => straightBetween(turns[i], turn));
  const points = [corners[0]];
  const stops = [0];
  for (let i = 1; i < last; i++) {
    const turn = turns[i];
    const [from, to] = [headings[i - 1], headings[i]];
    if (turn.radius !== 0) {
      const { centre, radius } = turn;
      const [x, z] = [corners[i][0] - centre[0], corners[i][1] - centre[1]];
      const over = Math.atan2(x / radius, -z / radius);
      for (const [a, b] of [
        [from, over],
        [over, to],
      ]) {
        const angle = Math.atan2(Math.sin(b - a), Math.cos(b - a));
        // Corners close together can leave no room for the whole curve: never go back for it.
        const backwards = angle * radius < 0;
        const count = Math.max(1, Math.ceil(Math.abs(angle) / 0.09));
        if (!backwards)
          for (let n = a === from ? 0 : 1; n <= count; n++)
            points.push(onTurn(turn, a + (angle * n) / count));
        else if (b === over) points.push(corners[i]);
        if (b === over) stops.push(points.length - 1);
      }
    } else {
      points.push(corners[i]);
      stops.push(points.length - 1);
    }
  }
  points.push(corners[last]);
  stops.push(points.length - 1);
  return { points, stops };
};

export interface Travel {
  t0: number;
  t1: number;
  /** Speed already carried at the start, m/s. */
  from?: number;
  /** Keep full speed through the end, as through first base or into a slide. */
  carry?: boolean;
  /** Seconds to full speed. Without it a short way is started faster than a long one. */
  ramp?: number;
  /** Where the way came from and where it goes on to, when it is one of several in a row. */
  behind?: GroundPoint;
  onward?: GroundPoint;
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
  { t0, t1, from = 0, carry = false, ramp, behind, onward }: Travel,
): TravelKeys | null => {
  const whole = [...(behind ? [behind] : []), ...points, ...(onward ? [onward] : [])];
  const { points: route, stops } = roundedRoute(whole);
  const cumulative = [0];
  for (let i = 1; i < route.length; i++)
    cumulative.push(cumulative[i - 1] + distance(route[i - 1], route[i]));
  // Only the stretch between the first and the last point is travelled.
  const begin = cumulative[stops[behind ? 1 : 0]];
  const total = cumulative[stops[stops.length - (onward ? 2 : 1)]] - begin;
  const span = t1 - t0;
  if (total < 0.05 || span <= 0.02) return null;

  // Someone who brakes evenly to a stop starts at twice the pace they average.
  const start = Math.min(from, (total / span) * 1.9);
  const usual = Math.min(0.9, span * 0.35);
  // A gentle stop leaves less time for the rest: not when somebody would have to run too fast.
  const spare = 2 * (span - usual / 2 - (total - (start * usual) / 2) / FASTEST);
  const gentle = Math.max(QUICKEST_STOP, Math.min(total / span / PULLS_UP, spare));
  const down = carry ? 0 : Math.min(gentle, span * 0.33);
  const up = ramp ? Math.min(ramp, span - down) : usual;
  const top = (total - (start * up) / 2) / (span - up / 2 - down / 2);
  const covered = (s: number): number => {
    if (s < up) return start * s + ((top - start) * s * s) / (2 * up);
    const first = ((start + top) * up) / 2;
    if (s <= span - down) return first + top * (s - up);
    const left = span - s;
    return total - (top * left * left) / (2 * down);
  };
  const pointAt = (travelled: number): GroundPoint => {
    const d = Math.min(cumulative[cumulative.length - 1], Math.max(0, begin + travelled));
    let i = 1;
    while (i < route.length - 1 && cumulative[i] < d) i++;
    const len = Math.max(1e-6, cumulative[i] - cumulative[i - 1]);
    const k = Math.min(1, Math.max(0, (d - cumulative[i - 1]) / len));
    const [a, b] = [route[i - 1], route[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  const headingAt = (d: number): number => yawToward(pointAt(d - 0.4), pointAt(d + 0.4));

  const keys: PathKey[] = [];
  let since = 0;
  for (const [until, step] of [
    [up, FINE_STEP],
    [span - down, KEY_STEP],
    [span, FINE_STEP],
  ]) {
    const steps = Math.ceil((until - since) / step - 1e-6);
    for (let i = 1; i <= steps; i++) {
      const s = since + ((until - since) * i) / steps;
      const d = span - s < 1e-6 ? total : covered(s);
      keys.push({ t: t0 + s, at: pointAt(d), yaw: headingAt(d) });
    }
    since = until;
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
