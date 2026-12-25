import type { Bag, BallPath, BallPoint, GroundSpot, Launch, Weather } from "../contract";
import { clamp, cos, hypot, keep, radians, sin } from "../math";
import { intoWall, isFair, roomAt, wallHeight } from "./field";

export const TICKS = 50;
const GRAVITY = 9.81;
/** Metres a second lost every second by a ball on the grass. */
const FRICTION = 5;
/** Ticks between two points of a path. The ball is never more than 2 cm off a true arc. */
const STEP = 5;

/** A thrown or loose ball: one plain arc along a line, and the roll after it. */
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

const trace = (arc: Arc, startTick: number): BallPath => {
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
  return { startTick, points, lands, leaves: null };
};

interface BallSpot {
  readonly x: number;
  readonly z: number;
  readonly height: number;
  readonly landed: boolean;
}
/** Every fielder looks ahead along the same path again and again, so whole ticks are kept. */
const looked = new WeakMap<BallPath, BallSpot[]>();

/** Where the ball is, `tick` counted from the start of the play. */
export const ballAt = (path: BallPath, tick: number): BallSpot => {
  if (!Number.isInteger(tick) || tick < 0) return workOut(path, tick);
  let spots = looked.get(path);
  if (!spots) looked.set(path, (spots = []));
  return (spots[tick] ??= workOut(path, tick));
};

const workOut = ({ points, startTick, lands }: BallPath, tick: number): BallSpot => {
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

/*
 * A batted ball: air, lift from backspin, wind and temperature, then hops and a roll, and
 * whatever wall it meets. The numbers for drag, lift and the grass come from the fielding of the
 * game before this one, where they gave major-league hits and home runs.
 */
const DRAG = 0.00623;
/** Lift at 28 degrees or higher. Flatter balls carry less of it. */
const LIFT = 0.00312;
/** Metres a second lost every second by a hit ball on the grass, hopping or rolling. */
const GRASS = 4.2;
/** Share of its speed downward that a ball keeps in a hop. */
const HOP = 0.4;
/** Share of its speed that a ball keeps when it comes back off a wall. */
const WALL = 0.38;
const MILD = 22.2;
const FROM_ZERO = 273.15;
/** Steps a second when a flight is worked out. */
const FINE = 100;
const LONGEST_FLIGHT = 14 * FINE;

export const battedPath = (launch: Launch, startTick: number, weather?: Weather): BallPath => {
  const angle = radians(launch.angle);
  const spray = radians(launch.spray);
  const across = launch.speed * cos(angle);
  let [x, h, z] = [0, 0.9, 0];
  let [vx, vh, vz] = [across * sin(spray), launch.speed * sin(angle), -across * cos(spray)];
  const [windX, windZ] = weather?.wind ?? [0, 0];
  // Warm air is thinner, so it holds the ball back less.
  const density = (MILD + FROM_ZERO) / ((weather?.celsius ?? MILD) + FROM_ZERO);
  const drag = DRAG * density;
  const lift = LIFT * density * clamp(launch.angle / 28, -0.4, 1);

  const points: BallPoint[] = [[0, 0, 0.9, 0]];
  let lands: number | null = null;
  let leaves: BallPath["leaves"] = null;
  const mark = (tick: number) => {
    if (tick > points[points.length - 1]![0])
      points.push([tick, millimetres(x), millimetres(h), millimetres(z)]);
  };
  const leave = (tick: number, how: "fence" | "bounce" | "foul") => {
    leaves ??= { tick: startTick + Math.ceil(tick), how };
  };

  for (let step = 1; step <= LONGEST_FLIGHT; step++) {
    const tick = (step * TICKS) / FINE;
    if (lands === null) {
      // Wind barely reaches a ball near the ground.
      const share = clamp(h / 12, 0, 1);
      const [rx, rz] = [vx - windX * share, vz - windZ * share];
      const flat = hypot(rx, rz);
      const speed = hypot(flat, vh);
      const up = flat > 0 ? (lift * speed * vh) / flat : 0;
      vx -= (drag * speed + up) * (rx / FINE);
      vz -= (drag * speed + up) * (rz / FINE);
      vh += (lift * speed * flat - drag * speed * vh - GRAVITY) / FINE;
    } else {
      const speed = hypot(vx, vz);
      const left = Math.max(0, speed - GRASS / FINE);
      if (speed > 0) [vx, vz] = [(vx * left) / speed, (vz * left) / speed];
      if (h > 0 || vh > 0) vh -= GRAVITY / FINE;
    }
    x += vx / FINE;
    h += vh / FINE;
    z += vz / FINE;

    if (hypot(x, z) > (isFair([x, z]) ? 100 : 15) && roomAt([x, z]) <= 0) {
      const how = !isFair([x, z]) && lands === null ? "foul" : lands === null ? "fence" : "bounce";
      if (h > wallHeight([x, z])) {
        mark(tick);
        leave(tick, how);
        // The rest of the way down, for the picture.
        while (h > 0 && how !== "bounce") {
          step++;
          vh -= GRAVITY / FINE;
          x += (vx *= 0.995) / FINE;
          z += (vz *= 0.995) / FINE;
          h = Math.max(0, h + vh / FINE);
          if (step % (STEP * (FINE / TICKS)) === 0 || h === 0) mark((step * TICKS) / FINE);
        }
        lands ??= points[points.length - 1]![0];
        break;
      }
      // Back off the wall, and no longer a catch.
      const [nx, nz] = intoWall([x, z]);
      const into = vx * nx + vz * nz;
      if (into > 0) {
        vx = (vx - 2 * into * nx) * WALL;
        vz = (vz - 2 * into * nz) * WALL;
      }
      const back = roomAt([x, z]) - 0.05;
      x += nx * back;
      z += nz * back;
      mark(tick);
      if (lands === null) {
        lands = tick;
        if (!isFair([x, z])) leave(tick, "foul");
      }
    }
    if (h <= 0 && vh < 0) {
      h = 0;
      if (lands === null) {
        lands = tick;
        // A flat ball keeps most of its speed, a steep one hops and stops.
        const flat = hypot(vx, vz);
        const total = hypot(flat, vh);
        const keeps = total > 0 ? 0.75 * (flat / total) * (flat / total) : 0;
        vx *= keeps;
        vz *= keeps;
        // Nothing bends once it is down, so a ball that lands fair rolls fair.
        if (!isFair([x, z])) leave(tick, "foul");
      }
      vh *= -HOP;
      if (vh < 0.7) vh = 0;
      mark(tick);
    }
    if (vh === 0 && h === 0 && hypot(vx, vz) === 0) {
      mark(tick);
      break;
    }
    if (step % (STEP * (FINE / TICKS)) === 0) mark(tick);
  }
  return { startTick, points, lands: lands ?? points[points.length - 1]![0], leaves };
};

/** Metres beyond which a relay man comes out for an outfielder's throw, and gets it unless it goes home. */
export const LONG_THROW = 72;
/** With a play at the plate they let it fly from farther out. */
export const relayFrom = (bag: Bag): number => (bag === 4 ? 92 : LONG_THROW);
/** Seconds a throw is in the air. A long one loses speed. */
export const throwTime = (far: number, arm: number): number =>
  (far / arm) * (1 + Math.max(0, far - 55) * 0.004);

/** Metres a ball can go in a direction before it reaches the wall. */
const roomAhead = (from: GroundSpot, dir: GroundSpot, most: number): number => {
  for (let gone = 0; gone < most; gone += 0.5)
    if (roomAt([from[0] + dir[0] * gone, from[1] + dir[1] * gone]) < 0.3)
      return Math.max(0, gone - 0.5);
  return most;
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
  const hang = throwTime(far, speed);
  const dir: GroundSpot = [aimX / length, aimZ / length];
  return trace(
    {
      from,
      dir,
      hang,
      carry: far,
      peak: (GRAVITY * hang * hang) / 8,
      roll: 12,
      wall: Math.max(far, roomAhead(from, dir, far + 14)),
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
): BallPath => {
  const dir: GroundSpot = [sin(side), cos(side)];
  const wall = roomAhead(from, dir, 14);
  return trace({ from, dir, hang: 0, carry: 0, peak: 0, roll: speed, wall }, startTick);
};
