import type { Vec3 } from "../field/geometry";
import { BALL_RADIUS, GRAVITY } from "../field/geometry";
import { groundHeight } from "../field/ground";
import type { BallSegment } from "./types";

type Flight = Extract<BallSegment, { kind: "flight" }>;

const NO_BREAK: Vec3 = [0, 0, 0];

/**
 * What air does to a baseball: a share of its speed for every metre, and lift from backspin per
 * (m/s)². The new engine's numbers for drag and lift (packages/engine/src/physics/ball.ts), so that
 * both draw the same arcs.
 */
const DRAG = 0.00623;
const LIFT = 0.00312;
/** A steady upward pull does what lift does to a hit that slows down, at this share of the lift. */
const STEADY = 0.8;
/** Degrees upward from which a hit has all of its backspin. */
const FULL_LOFT = 28;

/** Metres a second, on average, of a ball that gets from one point to another in this time. */
const paceOf = (from: Vec3, to: Vec3, seconds: number): number => {
  const [x, y, z] = [0, 1, 2].map((i) => (to[i] - from[i]) / seconds);
  // Up and down again takes speed too, however close together the ends are.
  return Math.hypot(x, z, Math.abs(y) + (GRAVITY * seconds) / 5);
};

/** Share of its speed that a flight loses to the air every second. */
export const airDrag = (from: Vec3, to: Vec3, seconds: number): number =>
  DRAG * paceOf(from, to, Math.max(1e-6, seconds));

/**
 * Free flight between two points in a fixed time: gravity, air that slows it down, and `spin`, the
 * constant acceleration that its spin gives it. Where and when it ends is given, never worked out.
 */
export const flight = (
  t0: number,
  t1: number,
  from: Vec3,
  to: Vec3,
  spin: Vec3 = NO_BREAK,
  drag = airDrag(from, to, t1 - t0),
): Flight => ({
  t0,
  t1,
  kind: "flight",
  from,
  to,
  accel: [spin[0], spin[1] - GRAVITY, spin[2]],
  drag,
});

/** A throw overhand: backspin holds it up, the more the harder it is thrown. */
export const thrown = (t0: number, t1: number, from: Vec3, to: Vec3): Flight =>
  flight(t0, t1, from, to, [0, LIFT * paceOf(from, to, Math.max(1e-6, t1 - t0)) ** 2, 0]);

/** A ball hit in the air: backspin carries it, less so off a flat swing. */
export const lofted = (t0: number, t1: number, from: Vec3, to: Vec3): Flight => {
  const seconds = Math.max(1e-6, t1 - t0);
  const flat = Math.hypot(to[0] - from[0], to[2] - from[2]) / seconds;
  const rises = (to[1] - from[1]) / seconds + (GRAVITY * seconds) / 2;
  const loft = Math.atan2(rises, flat) / ((FULL_LOFT * Math.PI) / 180);
  const lift = LIFT * STEADY * Math.min(1, Math.max(0, loft)) * flat * paceOf(from, to, seconds);
  return flight(t0, t1, from, to, [0, lift, 0]);
};

/** Below this, a share a second, drag is too small to divide by. */
const HARDLY = 1e-4;

/** Seconds that a ball without drag would need to get as far on its first speed. */
const coasted = (drag: number, s: number): number =>
  drag < HARDLY ? s : (1 - Math.exp(-drag * s)) / drag;
/** Metres that a steady acceleration of 1 m/s² has moved it by then. */
const pulledBy = (drag: number, s: number): number =>
  drag < HARDLY ? 0.5 * s * s : (s - coasted(drag, s)) / drag;

const startSpeed = ({ t0, t1, from, to, accel, drag = 0 }: Flight, i: number): number => {
  const d = Math.max(1e-6, t1 - t0);
  return (to[i] - from[i] - accel[i] * pulledBy(drag, d)) / coasted(drag, d);
};

export const flightVelocity = (seg: Flight, t: number): Vec3 => {
  const { accel, drag = 0 } = seg;
  const s = t - seg.t0;
  const left = Math.exp(-drag * s);
  return [0, 1, 2].map(
    (i) => startSpeed(seg, i) * left + accel[i] * coasted(drag, s),
  ) as unknown as Vec3;
};

export const flightPosition = (seg: Flight, t: number): Vec3 => {
  const { from, accel, drag = 0 } = seg;
  const s = Math.min(Math.max(1e-6, seg.t1 - seg.t0), Math.max(0, t - seg.t0));
  return [0, 1, 2].map(
    (i) => from[i] + startSpeed(seg, i) * coasted(drag, s) + accel[i] * pulledBy(drag, s),
  ) as unknown as Vec3;
};

/** The flight that starts at `from` and passes `through.at` on the way, for as long as it lasts. */
export const flightThrough = ({
  t0,
  t1,
  from,
  through,
  spin = NO_BREAK,
}: {
  t0: number;
  t1: number;
  from: Vec3;
  through: { t: number; at: Vec3 };
  spin?: Vec3;
}): Flight => {
  const drag = airDrag(from, through.at, through.t - t0);
  // Its first part, which ends there; the rest goes on the same way.
  const start = flight(t0, through.t, from, through.at, spin, drag);
  const d = t1 - t0;
  const to = [0, 1, 2].map(
    (i) => from[i] + startSpeed(start, i) * coasted(drag, d) + start.accel[i] * pulledBy(drag, d),
  ) as unknown as Vec3;
  return flight(t0, t1, from, to, spin, drag);
};

/** When a flight comes down to this height, or null if it is still above it at the end. */
export const flightReaches = (seg: Flight, height: number): number | null => {
  if (seg.to[1] >= height) return null;
  // Once below, it stays below: a ball that has begun to fall does not come up again.
  let [above, below] = [seg.t0, seg.t1];
  for (let i = 0; i < 40; i++) {
    const middle = (above + below) / 2;
    const falling = flightVelocity(seg, middle)[1] < 0;
    if (falling && flightPosition(seg, middle)[1] < height) below = middle;
    else above = middle;
  }
  return below;
};

/** Share of its speed downward that a ball keeps when it bounces, on grass or dirt. */
const BOUNCE = 0.45;
/** Metres a second lost every second to the grass. */
const GRASS = 4.2;
/** Share of its speed along the ground that it keeps. */
const AFTER_BOUNCE = 0.85;
/** Slower up than this, metres a second, a ball rolls. */
const ROLLS = 0.6;
/** Seconds of the last short hop, up into the glove or the hand. */
const LAST_HOP = 0.12;

/** How fast a ball sets off along the ground that covers these metres in this time. */
const setsOff = (metres: number, seconds: number): { speed: number; slows: number } => {
  const pace = metres / seconds;
  // Never slower than a fifth of its usual pace: it is still rolling when somebody picks it up.
  const slows = Math.min(GRASS, (1.6 * pace) / seconds);
  return { speed: pace + (slows * seconds) / 2, slows };
};

/**
 * What a ball does after a flight that ends on the ground: each hop is as high as the last way down
 * made it, until it only rolls, and all along the ground slows it down. It gets to `to` at `t1`.
 */
export const bounces = (last: Flight, t1: number, to: Vec3): BallSegment[] => {
  const from = last.to;
  const t0 = last.t1;
  const [x, z] = [to[0] - from[0], to[2] - from[2]];
  const metres = Math.hypot(x, z);
  const seconds = Math.max(1e-6, t1 - t0);
  const { speed, slows } = setsOff(metres, seconds);
  const at = (t: number): Vec3 => {
    const gone = (speed * (t - t0) - (slows * (t - t0) ** 2) / 2) / Math.max(1e-6, metres);
    const spot = [from[0] + x * gone, from[2] + z * gone] as const;
    return [spot[0], groundHeight(...spot) + BALL_RADIUS, spot[1]];
  };
  const lifted = to[1] > 1.5 * BALL_RADIUS;
  const ends = lifted ? Math.max(t0, t1 - LAST_HOP) : t1;
  const segments: BallSegment[] = [];
  let up = -flightVelocity(last, t0)[1] * BOUNCE;
  let t = t0;
  while (up > ROLLS && ends - t > 0.05) {
    const next = Math.min(ends, t + (2 * up) / GRAVITY);
    segments.push(flight(t, next, at(t), at(next), NO_BREAK, slows / speed));
    t = next;
    up *= BOUNCE;
  }
  if (ends > t) {
    const [first, then] = [t, ends].map((when) => speed - slows * (when - t0));
    segments.push({ t0: t, t1: ends, kind: "roll", from: at(t), to: at(ends), keeps: then / first }); // prettier-ignore
  }
  if (lifted) segments.push(flight(ends, t1, at(ends), to));
  return segments;
};

/** A ball hit into the ground on its way to `to`: down after `share` of it, and then `bounces`. */
export const grounded = (
  { t0, t1, from, to }: { t0: number; t1: number; from: Vec3; to: Vec3 },
  first: number,
): BallSegment[] => {
  const share = first / Math.hypot(to[0] - from[0], to[2] - from[2]);
  const down: Vec3 = [
    from[0] + (to[0] - from[0]) * share,
    BALL_RADIUS,
    from[2] + (to[2] - from[2]) * share,
  ];
  const rest = Math.hypot(to[0] - down[0], to[2] - down[2]);
  // The bounce takes some of its speed, so it was that much faster before.
  let lands = t0 + (t1 - t0) * share;
  for (let i = 0; i < 8; i++) lands = t0 + (first * AFTER_BOUNCE) / setsOff(rest, t1 - lands).speed;
  const hit = flight(t0, lands, from, down);
  return [hit, ...bounces(hit, t1, to)];
};

/** Share of the way that a rolling ball has done after a share `k` of the time. */
export const rolled = (keeps = 0, k: number): number => (2 * k - (1 - keeps) * k * k) / (1 + keeps);

/** Seconds a throw of this length spends in the air. */
export const throwTime = (metres: number, speed = 34): number => Math.max(0.28, metres / speed);
