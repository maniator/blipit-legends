import { isAttempt } from "./actionClock";
import { PITCH_CONTACT, pitcherStep } from "./battery";
import { clamp01, distanceXZ, headingTo, HOME, interpolate, moundHeight } from "./field";
import { easeBetween } from "./pitchMotion";
import { pose, stepDistance, stride, turn } from "./pose";
import { timeAfterContact, travelFraction } from "./postContact";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

export interface Route {
  player: BroadcastPlayer;
  destination: Vec3;
  facing: number;
  p: number;
  arrive: number;
  fly?: boolean;
  through?: "catch" | "slide" | "dive";
}

export const CATCH_COAST = 0.062;

export function originOf(player: BroadcastPlayer) {
  return player.role === "pitcher" ? pitcherStep(PITCH_CONTACT) : player.position;
}

/** Arc length of y = 4 * lane * t * (1 - t). Using the chord for the
 * gait misses most of a step on a long run into the gap. */
function arcLength(distance: number, lane: number, t: number) {
  if (!lane) return distance * t;
  const slope = (4 * lane) / distance;
  const integral = (k: number) => k * Math.sqrt(1 + k * k) + Math.asinh(k);
  return (distance * (integral(slope) - integral(slope * (1 - 2 * t)))) / (4 * slope);
}

/** Read the first flight off the bat, independent of whether a player
 * ultimately reaches a grounder, covers a bag, or chases a long carom. */
export function readAt(play: BroadcastPlay, { player, arrive }: Route) {
  const variation = player.number % 4;
  if (isAttempt(play.kind))
    return PITCH_CONTACT + (arrive - PITCH_CONTACT) * (0.038 + variation * 0.004);
  const long = play.kind === "home-run" || (play.kind === "flyout" && play.contact === "deep");
  const offset = long
    ? 0.012
    : play.contact === "ground" || play.contact === "line"
      ? 0.017
      : 0.018;
  return PITCH_CONTACT + offset + variation * 0.0013;
}

/** A delayed read, accelerating crossover, curved pursuit and shorter
 * adjustment steps. The body follows the tangent of the running lane,
 * then opens into the receiving stance without turning the long way. */
export function pursuit(play: BroadcastPlay, route: Route) {
  const { player, destination, facing, p, arrive, through } = route;
  const origin = originOf(player);
  const distance = distanceXZ(origin, destination);
  const course = headingTo(origin, destination);
  const read = readAt(play, route);
  const progress = travelFraction(play, p, read, arrive);
  const launch = 0.2;
  // The push into a dive carries the runner farther at speed. On
  // landing, the grass takes momentum faster than a running stride.
  const brake = through === "dive" ? 0.17 : through ? 0.25 : 0.2;
  // Mix a braking stride with one still running at the catch, preserving
  // both the exact endpoint and the desired speed at glove contact.
  const exit = through === "dive" ? 0.14 : through ? 0.42 : 0;
  const carry = exit * (1 - launch / 2);
  const fraction =
    (1 - carry) * stepDistance(progress, launch, brake) + carry * stepDistance(progress, launch, 0);
  const coveringFirst =
    player.role === "pitcher" &&
    (play.forceBase === 1 || play.kind === "double-play") &&
    destination[0] < -17;
  const side = coveringFirst || Math.sin(course - player.heading) < 0 ? -1 : 1;
  const lane = side * Math.min(3.6, distance * 0.106);
  const arc = 4 * lane * fraction * (1 - fraction);
  const position: Vec3 =
    progress >= 1 ? [...destination] : interpolate(origin, destination, fraction);
  position[0] += arc * Math.cos(course);
  position[2] -= arc * Math.sin(course);
  const angle = Math.atan2(4 * lane, distance);
  const end = course - angle;
  let coast = 0;
  if (through && p > arrive) {
    // Run out on the tangent, even when the clock changes scale at
    // possession. A diving torso brakes sooner than a sliding cleat.
    const stop = arrive + (through === "dive" ? 0.03 : CATCH_COAST);
    const take = timeAfterContact(play, arrive);
    const ratio = (timeAfterContact(play, stop) - take) / (take - timeAfterContact(play, read));
    const u = travelFraction(play, p, arrive, stop);
    coast = exit * Math.hypot(distance, 4 * lane) * ratio * u * (1 - 0.5 * u);
    position[0] += coast * Math.sin(end);
    position[2] += coast * Math.cos(end);
  }
  if (player.role === "pitcher") position[1] = moundHeight(position[0], position[2]);
  else if (origin[1])
    position[1] = origin[1] * (1 - clamp01((distance * fraction) / Math.min(2.6, distance || 1)));
  const run = pose(player, {
    position,
    motion: "run",
    motionProgress: stride(HOME, [arcLength(distance, lane, fraction) + coast, 0, 0]),
  });
  const tangent = course + Math.atan2(4 * lane * (1 - 2 * fraction), distance);
  run.strideWeight = Math.min(clamp01(progress / launch), clamp01((1 - progress) / brake));
  // Choose the short arc once, before its moving tangent can cross ±π.
  // Open on the side of the drive. The tangent on a curved chase can
  // point past dead centre at takeoff, choosing the opposite shoulder.
  const back = route.fly ? 1 - easeBetween(Math.cos(course - player.heading), -0.75, 0) : 0;
  const cross = angle * back;
  const start = course + angle - cross;
  const initial = turn(run, player.heading, start, progress / 0.16);
  const finishTurn = turn(run, end, facing, (progress - 0.77) / 0.23);
  const opening = cross * (1 - easeBetween(progress, 0.44, 0.79));
  const heading = tangent - opening + (initial.heading - start) + (finishTurn.heading - end);
  return turn(run, heading, heading, 1);
}
