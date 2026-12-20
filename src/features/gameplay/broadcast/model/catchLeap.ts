import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { type Assignment, relative, stance } from "./defensiveStance";
import { interpolate } from "./field";
import { easeBetween } from "./pitchMotion";
import { broadcastProgressAtElapsed } from "./play";
import { directionPoint } from "./pose";
import { pursuit } from "./pursuit";
import { pursuitSteps } from "./pursuitSteps";
import type { AnimatedPlayer, BroadcastPlay, Vec3 } from "./types";

interface Jump {
  actor: AnimatedPlayer;
  a: Assignment;
  take: number;
  elapsed: number;
}

/** Carry the last stride through the apex. A constant horizontal velocity
 * during flight puts the original catch at its exact position and time. */
export function catchLeap(play: BroadcastPlay, { actor, a, take, elapsed }: Jump) {
  const steps = actor.defense?.steps;
  const hands = actor.hands;
  if (!steps || !hands?.glove || elapsed < -440) return;
  const { plant, facing, sign } = stance(a);
  const approach = (dt: number) => ({
    player: a.player,
    destination: plant,
    facing,
    arrive: a.catchAt,
    fly: true,
    p: broadcastProgressAtElapsed(pace, play, take + dt),
  });
  const prior = pursuit(play, approach(-350));
  const carry = (dt: number): Vec3 => [
    plant[0] + ((plant[0] - prior.position[0]) * dt) / 460,
    plant[1],
    plant[2] + ((plant[2] - prior.position[2]) * dt) / 460,
  ];
  const launch = pursuit(play, approach(-255));
  const landing = carry(250);
  steps.leap = {
    ms: elapsed,
    launch: carry(-255),
    heading: launch.heading,
    plant: Math.round(pursuitSteps(play, approach(-285), a).phase),
    landing,
  };
  const brake = Math.min(100, Math.max(0, elapsed - 200));
  const dt = Math.min(elapsed, 200) + brake * (1 - brake / 200);
  const position = interpolate(actor.position, carry(dt), easeBetween(elapsed, -350, -200));
  const glove = hands.glove;
  glove[0] += position[0] - actor.position[0];
  glove[2] += position[2] - actor.position[2];
  actor.position = position;
  actor.facing = directionPoint(actor);
  if (elapsed <= 0) return;
  // Give with the ball and pull it toward the chest on landing.
  const tuck = easeBetween(elapsed, 0, 390);
  const rise = easeBetween(elapsed, 310, 560);
  hands.glove = interpolate(
    glove,
    relative(position, facing, {
      height: 1.17 + 0.13 * rise,
      left: sign * 0.16,
      forward: 0.35,
    }),
    tuck,
  );
}
