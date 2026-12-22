import type { BallPath, BallPoint, GroundSpot, Launch } from "../contract";
import { cos, hypot, keep, radians, sin } from "../math";
import { FENCE_HEIGHT, fenceAt, HOME } from "./field";

export const TICKS = 50;
const GRAVITY = 9.81;
/** Metres a second lost every second by a ball on the grass. */
const FRICTION = 5;
/** Ticks between two points of a path. The ball is never more than 2 cm off a true arc. */
const STEP = 5;

/** One plain arc along a line, and the roll after it. */
interface Arc {
  from: GroundSpot;
  /** Unit direction along the ground. */
  dir: GroundSpot;
  /** Seconds in the air, 0 for a ball on the ground from the start. */
  hang: number;
  /** Metres covered in the air. */
  carry: number;
  /** Metres above the hand or bat at the top. */
  peak: number;
  /** Metres a second when it starts to roll. */
  roll: number;
  /** Metres from the start at which a wall stops it. */
  wall: number;
}

const heightAt = (arc: Arc, seconds: number): number => {
  if (seconds >= arc.hang) return 0;
  const part = seconds / arc.hang;
  return (1 - part) * 1.2 + 4 * arc.peak * part * (1 - part);
};

/** Metres covered, wall or no wall. */
const goneAt = (arc: Arc, seconds: number): number => {
  if (seconds < arc.hang) return (arc.carry * seconds) / arc.hang;
  const rolling = Math.min(seconds - arc.hang, arc.roll / FRICTION);
  return arc.carry + rolling * (arc.roll - (FRICTION * rolling) / 2);
};

const millimetres = (metres: number): number => keep(metres, 3);

const trace = (arc: Arc, startTick: number, leaves: BallPath["leaves"] = null): BallPath => {
  const { from, dir, hang, carry, wall } = arc;
  const down = hang * TICKS;
  // Off the wall is as good as off the ground.
  const lands = hang > 0 && wall < carry ? (down * wall) / carry : down;
  const end = down + (arc.roll / FRICTION) * TICKS;
  const times = [lands, down, end];
  for (let tick = 0; tick < end; tick += STEP) times.push(tick);
  times.sort((a, b) => a - b);
  const points: BallPoint[] = [];
  for (const tick of times) {
    if (points.length > 0 && tick === points[points.length - 1]![0]) continue;
    const gone = goneAt(arc, tick / TICKS);
    const at = Math.min(gone, wall);
    points.push([
      tick,
      millimetres(from[0] + dir[0] * at),
      millimetres(heightAt(arc, tick / TICKS)),
      millimetres(from[1] + dir[1] * at),
    ]);
    if (gone >= wall && tick >= down) break;
  }
  return { startTick, points, lands, leaves };
};

/** Where the ball is, `tick` counted from the start of the play. */
export const ballAt = (
  { points, startTick, lands }: BallPath,
  tick: number,
): { x: number; z: number; height: number; landed: boolean } => {
  const since = Math.max(0, tick - startTick);
  const landed = since >= lands;
  // The first point after this moment.
  let low = 0;
  let high = points.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (points[middle]![0] > since) high = middle;
    else low = middle + 1;
  }
  const [t0, x0, h0, z0] = points[Math.max(0, low - 1)]!;
  const [t1, x1, h1, z1] = points[Math.min(low, points.length - 1)]!;
  const part = t1 > t0 ? (since - t0) / (t1 - t0) : 0;
  return {
    x: x0 + (x1 - x0) * part,
    z: z0 + (z1 - z0) * part,
    height: h0 + (h1 - h0) * part,
    landed,
  };
};

/** Where it first touches the ground or a wall. */
export const landingOf = (path: BallPath): GroundSpot => {
  const { x, z } = ballAt(path, path.startTick + path.lands);
  return [x, z];
};

/** Tick at which the ball has stopped by itself. */
export const restTick = (path: BallPath): number =>
  path.startTick + Math.ceil(path.points[path.points.length - 1]![0]);

/** A batted ball. A plain stand-in for real flight, good enough to field; piece 3 replaces it. */
export const battedPath = (launch: Launch, startTick: number): BallPath => {
  const angle = radians(launch.angle);
  const spray = radians(launch.spray);
  const dir: GroundSpot = [sin(spray), -cos(spray)];
  const across = launch.speed * cos(angle);
  const fence = fenceAt(dir);
  const ground = { from: HOME, dir, hang: 0, carry: 0, peak: 0, wall: fence - 0.5 };
  const isFoul = Math.abs(launch.spray) > 45;
  if (launch.angle <= 2)
    return trace(
      { ...ground, roll: across * 0.85 },
      startTick,
      isFoul ? { tick: startTick + 1, how: "foul" } : null,
    );
  // Drag shortens a flight and backspin holds it up, both more for a hard, high ball. Fitted to
  // within 4 m and a tenth of a second of today's game, which steps through the air.
  const { speed } = launch;
  const steep = speed * sin(angle);
  const inVacuum = (2 * steep) / GRAVITY;
  const hang = (inVacuum * 1.1) / (1 - 0.006 * speed + 0.013 * steep);
  const arc: Arc = {
    ...ground,
    hang,
    peak: (GRAVITY * hang * hang) / 8,
    carry: (across * inVacuum * 1.6) / (1 + 0.0035 * speed + 0.057 * steep),
    roll: across * 0.45,
  };
  if (isFoul) {
    const path = trace({ ...arc, roll: 0 }, startTick);
    return { ...path, leaves: { tick: startTick + Math.ceil(path.lands), how: "foul" } };
  }
  if (arc.carry > fence) {
    const seconds = (hang * fence) / arc.carry;
    if (heightAt(arc, seconds) > FENCE_HEIGHT)
      return trace({ ...arc, wall: arc.carry }, startTick, {
        tick: startTick + Math.ceil(seconds * TICKS),
        how: "fence",
      });
    // Off the wall: it drops at the foot of it.
    return trace({ ...arc, roll: 0 }, startTick);
  }
  if (arc.carry > fence - 2 && arc.roll > 6)
    return trace(arc, startTick, {
      tick: startTick + Math.ceil(hang * TICKS) + 10,
      how: "bounce",
    });
  return trace(arc, startTick);
};

/** A throw at chest height. `offLine` is how far beside the target it goes, in metres. */
export const thrownPath = (
  from: GroundSpot,
  to: GroundSpot,
  speed: number,
  offLine: number,
  startTick: number,
): BallPath => {
  const dx = to[0] - from[0];
  // Dropped where the thrower stands, it still has to go some way.
  const dz = dx === 0 && to[1] === from[1] ? -0.5 : to[1] - from[1];
  const far = Math.max(0.5, hypot(dx, dz));
  const aimX = dx / far - (dz / far) * (offLine / far);
  const aimZ = dz / far + (dx / far) * (offLine / far);
  const length = hypot(aimX, aimZ);
  const hang = far / speed;
  return trace(
    {
      from,
      dir: [aimX / length, aimZ / length],
      hang,
      carry: far,
      peak: (GRAVITY * hang * hang) / 8,
      roll: 12,
      wall: far + 14,
    },
    startTick,
  );
};

/** A ball rolling free: a pitch that got past the catcher, or one that was bobbled. */
export const loosePath = (
  side: number,
  speed: number,
  startTick: number,
  from: GroundSpot = [0, 1.75],
): BallPath =>
  trace(
    { from, dir: [sin(side), cos(side)], hang: 0, carry: 0, peak: 0, roll: speed, wall: 14 },
    startTick,
  );
