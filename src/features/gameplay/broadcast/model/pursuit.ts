import { PITCH_CONTACT, pitcherStep } from "./battery";
import { clamp01, distanceXZ, headingTo, interpolate, moundHeight } from "./field";
import { pose, stepDistance, stride, turn } from "./pose";
import { travelFraction } from "./postContact";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

interface Route {
  player: BroadcastPlayer;
  destination: Vec3;
  facing: number;
  p: number;
  arrive: number;
  through?: boolean;
}

export function originOf(player: BroadcastPlayer) {
  return player.role === "pitcher" ? pitcherStep(PITCH_CONTACT) : player.position;
}

/** A delayed read, accelerating crossover, curved pursuit and shorter
 * adjustment steps. The body follows the tangent of the running lane,
 * then opens into the receiving stance without turning the long way. */
export function pursuit(play: BroadcastPlay, route: Route) {
  const { player, destination, facing, p, arrive, through } = route;
  const origin = originOf(player);
  const distance = distanceXZ(origin, destination);
  const course = headingTo(origin, destination);
  const t = travelFraction(play, p, PITCH_CONTACT, arrive);
  const read = 0.038 + (player.number % 4) * 0.004;
  const progress = clamp01((t - read) / (1 - read));
  const brake = through ? 0.115 : 0.18;
  const finish = (1 - progress) / brake;
  const travel =
    finish < 1
      ? 1 - (brake * finish ** 3 * (1 - finish / 2)) / (0.9 - brake / 2)
      : stepDistance(progress, 0.2, brake);
  const fraction = through ? travel * 0.83 + 0.17 * progress ** 2 : travel;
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
  if (player.role === "pitcher") position[1] = moundHeight(position[0], position[2]);
  else if (origin[1])
    position[1] = origin[1] * (1 - clamp01((distance * fraction) / Math.min(2.6, distance || 1)));
  const run = pose(player, {
    position,
    motion: "run",
    motionProgress: stride(origin, position),
  });
  const tangent = course + Math.atan2(4 * lane * (1 - 2 * fraction), distance);
  run.strideWeight = Math.min(clamp01(progress / 0.2), clamp01((1 - progress) / brake));
  // Choose the short arc once, before its moving tangent can cross ±π.
  const angle = Math.atan2(4 * lane, distance);
  const start = course + angle,
    end = course - angle;
  const initial = turn(run, player.heading, start, progress / 0.24);
  const finishTurn = turn(run, end, facing, (progress - 0.66) / 0.34);
  const heading = tangent + (initial.heading - start) + (finishTurn.heading - end);
  return turn(run, heading, heading, 1);
}

/** Keep the last step going after a running catch. Braking is independent
 * of frame history, so slow motion and a seek have the same footprint. */
export function followCatch(origin: Vec3, plant: Vec3, amount: number): Vec3 {
  const course = headingTo(origin, plant);
  const step = Math.min(0.95, distanceXZ(origin, plant) * 0.047) * amount * (2 - amount);
  return [Math.sin(course) * step, 0, Math.cos(course) * step];
}
