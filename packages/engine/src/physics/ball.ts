import type { BallPath, GroundSpot, Launch } from "../contract";
import { cos, hypot, radians, sin } from "../math";
import { FENCE_HEIGHT, fenceAt, HOME } from "./field";

export const TICKS = 50;
const GRAVITY = 9.81;
/** Metres a second lost every second by a ball on the grass. */
const FRICTION = 5;

const heightAt = (path: BallPath, seconds: number): number => {
  if (seconds >= path.hang) return 0;
  const part = seconds / path.hang;
  return (1 - part) * 1.2 + 4 * path.peak * part * (1 - part);
};

/** Metres covered and height above the ground, `tick` counted from the start of the play. */
export const ballAt = (
  path: BallPath,
  tick: number,
): { x: number; z: number; height: number; landed: boolean } => {
  const seconds = Math.max(0, (tick - path.startTick) / TICKS);
  const inAir = seconds < path.hang;
  let gone: number;
  if (inAir) gone = (path.carry * seconds) / path.hang;
  else {
    const rolling = Math.min(seconds - path.hang, path.roll / FRICTION);
    gone = path.carry + rolling * (path.roll - (FRICTION * rolling) / 2);
  }
  // Off the wall is as good as off the ground: it can't be caught for an out any more.
  const stopped = gone >= path.wall;
  gone = Math.min(gone, path.wall);
  return {
    x: path.from[0] + path.dir[0] * gone,
    z: path.from[1] + path.dir[1] * gone,
    height: heightAt(path, seconds),
    landed: !inAir || stopped,
  };
};

/** Tick at which the ball has stopped by itself. */
export const restTick = (path: BallPath): number =>
  path.startTick + Math.ceil((path.hang + path.roll / FRICTION) * TICKS);

/** A batted ball. A plain stand-in for real flight, good enough to field; piece 3 replaces it. */
export const battedPath = (launch: Launch, startTick: number): BallPath => {
  const angle = radians(launch.angle);
  const spray = radians(launch.spray);
  const dir: GroundSpot = [sin(spray), -cos(spray)];
  const across = launch.speed * cos(angle);
  const fence = fenceAt(dir);
  const path: BallPath = {
    from: HOME,
    dir,
    startTick,
    hang: 0,
    carry: 0,
    peak: 0,
    roll: across * 0.85,
    wall: fence - 0.5,
    leaves: null,
  };
  if (launch.angle <= 2) return path;
  path.hang = ((2 * launch.speed * sin(angle)) / GRAVITY) * 1.08;
  path.peak = (GRAVITY * path.hang * path.hang) / 8;
  path.carry = across * path.hang * (1 - 0.0062 * launch.speed);
  path.roll = across * 0.45;
  if (path.carry > fence) {
    const seconds = (path.hang * fence) / path.carry;
    if (heightAt(path, seconds) > FENCE_HEIGHT) {
      path.wall = path.carry;
      path.leaves = { tick: startTick + Math.ceil(seconds * TICKS), how: "fence" };
    } else {
      // Off the wall: it drops at the foot of it.
      path.roll = 0;
    }
  } else if (path.carry > fence - 2 && path.roll > 6) {
    path.leaves = { tick: startTick + Math.ceil(path.hang * TICKS) + 10, how: "bounce" };
  }
  return path;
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
  return {
    from,
    dir: [aimX / length, aimZ / length],
    startTick,
    hang,
    carry: far,
    peak: (GRAVITY * hang * hang) / 8,
    roll: 12,
    wall: far + 14,
    leaves: null,
  };
};

/** A pitch that got away from the catcher, rolling to the backstop. */
export const loosePath = (side: number, speed: number, startTick: number): BallPath => ({
  from: [0, 1.75],
  dir: [sin(side), cos(side)],
  startTick,
  hang: 0,
  carry: 0,
  peak: 0,
  roll: speed,
  wall: 14,
  leaves: null,
});
