import type { FielderNow, GroundSpot, RunnerNow } from "../contract";
import { clamp, hypot } from "../math";
import { TICKS } from "./ball";
import { isAtFence } from "./field";

/** Metres a second gained every second. A fielder reads the ball while speeding up; a runner just goes. */
const FIELDER_PICKUP = 4.6;
const RUNNER_PICKUP = 7;
/** Metres a second lost every second when stopping or turning back. */
const BRAKE = 12;
const FIELDER_BRAKE = 24;

/** Seconds to cover a distance, starting at `pace` toward it (below zero is away from it). */
const timeFor = (
  distance: number,
  pace: number,
  top: number,
  pickup: number,
  brake = BRAKE,
): number => {
  if (distance <= 0) return 0;
  if (pace < 0)
    return -pace / brake + timeFor(distance + (pace * pace) / (2 * brake), 0, top, pickup);
  const from = Math.min(pace, top);
  const build = (top * top - from * from) / (2 * pickup);
  if (distance < build) return (Math.sqrt(from * from + 2 * pickup * distance) - from) / pickup;
  return (top - from) / pickup + (distance - build) / top;
};

type Mover = Pick<FielderNow, "x" | "z" | "vx" | "vz" | "speed">;

/** Seconds a fielder needs to get within `reach` of a spot, from the way they are moving now. */
export const fielderTime = (f: Mover, to: GroundSpot, reach: number): number => {
  const dx = to[0] - f.x;
  const dz = to[1] - f.z;
  const far = hypot(dx, dz);
  if (far <= reach) return 0;
  const pace = (f.vx * dx + f.vz * dz) / far;
  return timeFor(far - reach, pace, f.speed, FIELDER_PICKUP, FIELDER_BRAKE);
};
/** Metres a fielder covers in the first seconds from a standing start. */
export const fromRest = (seconds: number, top: number): number => {
  const build = top / FIELDER_PICKUP;
  return seconds < build ? (FIELDER_PICKUP * seconds * seconds) / 2 : top * (seconds - build / 2);
};
/** Seconds a runner needs for a distance along the bases, from the pace they have now. */
export const runnerTime = (distance: number, pace: number, top: number): number =>
  timeFor(distance, pace, top, RUNNER_PICKUP);

/** One tick toward a spot, or to a stop. */
export const moveToward = (f: FielderNow, to: GroundSpot | null): void => {
  // Fifty times a second for everyone on the field, so without building any lists.
  const dx = to ? to[0] - f.x : 0;
  const dz = to ? to[1] - f.z : 0;
  const far = hypot(dx, dz);
  // There already.
  if (far < 0.05 && hypot(f.vx, f.vz) < 0.2) {
    f.vx = 0;
    f.vz = 0;
    return;
  }
  // Full speed until the last steps.
  const want = Math.min(f.speed, far / 0.3);
  const ax = far > 0 ? (dx / far) * want - f.vx : -f.vx;
  const az = far > 0 ? (dz / far) * want - f.vz : -f.vz;
  const change = hypot(ax, az);
  const slows = ax * f.vx + az * f.vz < 0;
  const most = (slows ? FIELDER_BRAKE : FIELDER_PICKUP) / TICKS;
  const share = change > most ? most / change : 1;
  f.vx += ax * share;
  f.vz += az * share;
  f.x += f.vx / TICKS;
  f.z += f.vz / TICKS;
  f.ran += hypot(f.vx, f.vz) / TICKS;
};

/** One tick of a leap: nothing to push off from, so the way they were going is the way they go. */
export const drift = (f: FielderNow): void => {
  f.x += f.vx / TICKS;
  f.z += f.vz / TICKS;
  f.ran += hypot(f.vx, f.vz) / TICKS;
};

/** A runner's pace one tick later: `way` is 1 to go on, -1 to go back, 0 to stop. */
export const nextPace = ({ pace, speed }: RunnerNow, way: -1 | 0 | 1): number => {
  const slows = way === 0 || pace * way < 0;
  const step = (slows ? BRAKE : RUNNER_PICKUP) / TICKS;
  const aim = way * speed;
  return pace < aim ? Math.min(aim, pace + step) : Math.max(aim, pace - step);
};
/** How far a runner has come, and how fast they go, after running from a standstill. */
export const jumpOff = (seconds: number, speed: number): { ran: number; pace: number } => {
  const time = Math.max(0, seconds);
  const build = speed / RUNNER_PICKUP;
  return {
    ran: time < build ? (RUNNER_PICKUP * time * time) / 2 : speed * (time - build / 2),
    pace: clamp(RUNNER_PICKUP * time, 0, speed),
  };
};
/** Seconds lost on every bag rounded, and the share of the pace that is left. */
export const TURN = { costs: 0.12, keeps: 0.86 };

/** How far a fielder reaches from where they stand, in metres. Height will change these. */
export const REACH = {
  standing: { reach: 1.05, top: 2.4 },
  dive: { reach: 2.45, top: 1.2 },
  leap: { reach: 1.05, top: 3.05 },
  /** With a foot against the fence and the glove over it. */
  fence: { reach: 1.05, top: 3.4 },
  /** A pitcher follows through off balance, so only a ball right at them is theirs. */
  pitcher: { reach: 0.5, top: 2.4 },
} as const;
/** How far someone in a dive or a leap reaches from this spot. */
export const lungeReach = (how: "dive" | "leap", spot: GroundSpot) =>
  how === "leap" && isAtFence(spot) ? REACH.fence : REACH[how];
/** Seconds a dive and a leap last. */
export const LUNGE_LASTS = { dive: 0.35, leap: 0.45 };
