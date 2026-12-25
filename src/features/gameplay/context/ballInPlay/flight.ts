import { fenceDistance, pointAt, WALL_HEIGHT_FT } from "./field";
import type { Launch } from "./launch";
import { clamp, cosDeg, sinDeg } from "./playMath";
import type { Weather } from "./weather";
import { NEUTRAL_WEATHER } from "./weather";

/** Where the ball is at one moment. `z` is its height in feet. */
export interface BallPoint {
  t: number;
  x: number;
  y: number;
  z: number;
}

export interface BallFlight {
  /** The ball every 0.05 s, from contact until it stops rolling. */
  path: BallPoint[];
  /** Index in `path` of the first point after it touches the ground or the wall. */
  landingIndex: number;
  /** Seconds in the air. */
  hangTime: number;
  /** Feet from home plate to where it lands, or to where it leaves the park. */
  distance: number;
  clearsWall: boolean;
  /** It reaches the wall in the air, too low to clear it. */
  hitsWall: boolean;
}

const MPH_TO_FPS = 1.46667;
const GRAVITY = 32.174;
const CONTACT_HEIGHT_FT = 3;
const STEP_S = 0.01;
const STEPS_PER_POINT = 5;
const MAX_STEPS = 1200;
const DRAG = 0.0019;
/** Lift from backspin at 28° or higher. Flatter balls carry less of it. */
const LIFT = 0.00095;
const ROLL_DECELERATION = 12;
const ROLL_LIMIT_S = 12;
const STANDARD_TEMPERATURE_F = 72;
const ABSOLUTE_ZERO_F = -459.67;

export const flyBall = (launch: Launch, weather: Weather = NEUTRAL_WEATHER): BallFlight => {
  const { exitVelocityMph, launchAngle, angle } = launch;
  const speed = exitVelocityMph * MPH_TO_FPS;
  const outX = sinDeg(angle);
  const outY = cosDeg(angle);

  const windSpeed = weather.windMph * MPH_TO_FPS;
  const windX = sinDeg(weather.windTowardDeg) * windSpeed;
  const windY = cosDeg(weather.windTowardDeg) * windSpeed;

  // Warm air is thinner, so it holds the ball back less.
  const density =
    (STANDARD_TEMPERATURE_F - ABSOLUTE_ZERO_F) / (weather.temperatureF - ABSOLUTE_ZERO_F);
  const drag = DRAG * density;
  const lift = LIFT * density * clamp(launchAngle / 28, -0.4, 1);

  let x = 0;
  let y = 0;
  let z = CONTACT_HEIGHT_FT;
  let vx = outX * cosDeg(launchAngle) * speed;
  let vy = outY * cosDeg(launchAngle) * speed;
  let vz = sinDeg(launchAngle) * speed;
  let t = 0;
  const path: BallPoint[] = [{ t, x, y, z }];
  const wall = fenceDistance(angle);
  let clearsWall = false;
  let hitsWall = false;

  for (let step = 1; step <= MAX_STEPS; step++) {
    // Wind barely reaches a ball near the ground.
    const windShare = clamp(z / 40, 0, 1);
    const rx = vx - windX * windShare;
    const ry = vy - windY * windShare;
    const across = Math.sqrt(rx * rx + ry * ry);
    const airspeed = Math.sqrt(across * across + vz * vz);
    const liftAcross = across > 0 ? (-lift * airspeed * vz) / across : 0;
    vx += (-drag * airspeed * rx + liftAcross * rx) * STEP_S;
    vy += (-drag * airspeed * ry + liftAcross * ry) * STEP_S;
    vz += (-GRAVITY - drag * airspeed * vz + lift * airspeed * across) * STEP_S;
    x += vx * STEP_S;
    y += vy * STEP_S;
    z += vz * STEP_S;
    t = step * STEP_S;

    if (Math.sqrt(x * x + y * y) >= wall) {
      clearsWall = z > WALL_HEIGHT_FT;
      hitsWall = !clearsWall;
      break;
    }
    if (z <= 0) break;
    if (step % STEPS_PER_POINT === 0) path.push({ t, x, y, z });
  }

  const hangTime = t;
  const distance = Math.sqrt(x * x + y * y);
  const landingIndex = path.length;
  path.push({ t, x, y, z: 0 });
  const flight = { path, landingIndex, hangTime, distance, clearsWall, hitsWall };
  if (clearsWall) return flight;

  if (hitsWall) {
    // It comes back off the wall and dies on the warning track.
    const rebound = pointAt(angle, wall - 12);
    path.push({ t: t + 0.7, ...rebound, z: 0 });
    path.push({ t: t + ROLL_LIMIT_S, ...rebound, z: 0 });
    return flight;
  }

  // On the ground: a flat ball keeps most of its speed, a steep one hops and stops.
  const across = Math.sqrt(vx * vx + vy * vy);
  const total = Math.sqrt(across * across + vz * vz);
  const flatness = total > 0 ? across / total : 0;
  const rollSpeed = across * 0.79 * flatness * flatness;
  const dirX = across > 0 ? vx / across : outX;
  const dirY = across > 0 ? vy / across : outY;
  const stopsAfter = rollSpeed / ROLL_DECELERATION;
  let last: BallPoint = path[landingIndex];
  for (let rolled = 0.05; rolled < stopsAfter; rolled += 0.05) {
    const along = rollSpeed * rolled - (ROLL_DECELERATION * rolled * rolled) / 2;
    const next = { t: hangTime + rolled, x: x + dirX * along, y: y + dirY * along, z: 0 };
    if (Math.sqrt(next.x * next.x + next.y * next.y) >= wall - 1) break;
    path.push(next);
    last = next;
  }
  path.push({ ...last, t: hangTime + ROLL_LIMIT_S });
  return flight;
};
