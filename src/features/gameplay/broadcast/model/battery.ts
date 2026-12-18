import { fnv1a } from "@storage/hash";

import {
  ATTEMPT,
  deliveryPhase,
  isAttempt,
  PITCH_CONTACT,
  RELEASE,
  RETURN_CATCH,
} from "./actionClock";
import { catcherThrow } from "./catcherThrow";
import { BASES, clamp01, interpolate, waypoint } from "./field";
import {
  capture,
  DELIVERY,
  deliveryOrigin,
  easeBetween,
  pitchMotionProgress,
  throwingPath,
} from "./pitchMotion";
import type { BroadcastPlay, BroadcastPlayer, HandTargets, Vec3 } from "./types";

export { PITCH_CONTACT, RELEASE, RETURN_CATCH };
export const CONTACT: Vec3 = [0, 1.04, 0.22];
// Stride-foot location on the slope, mirrored for left-handed deliveries.
export const STRIDE_PLANT: Vec3 = [-0.26, 0.23, 17.13];

export const returnsToPitcher = (play: BroadcastPlay) =>
  !play.intentionalWalk &&
  ["called-strike", "swinging-strike", "strikeout", "ball", "walk"].includes(play.kind);

export const isSteal = (play: BroadcastPlay) => isAttempt(play.kind);

export function arc(
  from: Vec3,
  to: Vec3,
  { progress, height }: { progress: number; height: number },
): Vec3 {
  const t = clamp01(progress);
  const point = interpolate(from, to, t);
  point[1] += 4 * height * t * (1 - t);
  return point;
}

export { waypoint } from "./field";

const side = (p?: BroadcastPlayer) => (p?.handedness === "L" ? -1 : 1);
export function initialBall(players: BroadcastPlayer[]): Vec3 {
  return [side(players.find((p) => p.role === "pitcher")) * 0.05, 1.64, 18.12];
}

/** Shared origin for pitchers who must field or cover a base after contact. */
export function pitcherStep(p: number) {
  return deliveryOrigin(pitchMotionProgress(p));
}

function delivery(pitcher: BroadcastPlayer | undefined, p: number, stretch: boolean) {
  const sign = side(pitcher);
  const style = parseInt(fnv1a(pitcher?.id ?? ""), 16);
  const slot = (style % 5) * 0.022;
  const q = pitchMotionProgress(p);
  const motion = capture(q);
  const rise = stretch ? 0.06 : 0.12 + ((style >> 4) & 3) * 0.018;
  const release = throwingPath(DELIVERY, sign, slot);
  const set: Vec3 = [sign * 0.05, 1.64, 18.12];
  const rest = waypoint(p, [
    [0, set],
    [0.065, [sign * 0.08, 1.64 + rise, 18.2]],
    [0.18, [-sign * 0.09, 1.43, 17.06]],
    [0.32, [-sign * 0.25, 1.16, 17.28]],
    [0.54, [sign * 0.34, 1.29, 18.2]],
    [0.89, [sign * 0.3, 1.43, 18.24]],
    [1, set],
  ]);
  const blend = easeBetween(p, 0.065, 0.091) * (1 - easeBetween(p, 0.192, 0.247));
  const hand = blend ? interpolate(rest, throwingPath(q, sign, slot, motion), blend) : rest;
  const returned: Vec3 = [-sign * 0.17, 1.65, 17.99];
  const mitt = waypoint(p, [
    [0, [-sign * 0.05, 1.64, 18.08]],
    [0.065, [-sign * 0.06, 1.64 + rise, 18.15]],
    [0.112, [-sign * 0.27, 1.68, 17.65]],
    [RELEASE, [-sign * 0.31, 1.47, 17.35]],
    [0.32, [-sign * 0.28, 1.35, 17.12]],
    [0.55, [-sign * 0.25, 1.38, 18.16]],
    [0.85, returned],
    [RETURN_CATCH, returned],
    [0.935, [-sign * 0.15, 1.62, 18.1]],
    [1, set],
  ]);
  const hands: HandTargets = {
    throwing: hand,
    glove: mitt,
    squeeze: p < 0.07 ? 1 : clamp01((p - RETURN_CATCH) / 0.023),
  };
  return { hands, hand, release, returned, mitt, step: deliveryOrigin(q, motion) };
}

export function sampleBattery(play: BroadcastPlay, p: number) {
  const players = play.before.players;
  const pitcher = players.find((player) => player.role === "pitcher");
  const catcher = players.find((player) => player.role === "catcher");
  const throwingSide = side(catcher);
  const returning = returnsToPitcher(play);
  const stealing = isSteal(play);
  const stretch = players.some((player) => player.role === "runner");
  const pitch = play.intentionalWalk ? 0 : deliveryPhase(play, p);
  const windup = delivery(pitcher, pitch, stretch);
  const outside = play.kind === "ball" || play.kind === "walk";
  const high = play.pitchType === "fastball";
  const target: Vec3 = outside
    ? [throwingSide * 0.33, high ? 1.07 : 0.86, -1.005]
    : [throwingSide * (high ? 0.05 : 0.13), high ? 1.08 : 0.925, -0.97];
  const exchange: Vec3 = [-0.035 * throwingSide, 1.02, -1.01];
  // A steal starts with the runner's break. Gather, transfer and then
  // fire to the bag in the final ~1.4 s before the infielder receives it.
  const catchAt = stealing ? ATTEMPT.receive : PITCH_CONTACT;
  const transfer = stealing ? ATTEMPT.transfer : 0.505;
  const toss = stealing ? ATTEMPT.throw : 0.655;
  const ready: Vec3 = [0.14 * throwingSide, 0.91, -1.06];
  const reach = stealing ? ready : target;
  const pop = stealing ? catcherThrow(p, play.stealBase ?? 2, throwingSide, exchange) : undefined;
  const glove =
    pop && p >= transfer
      ? pop.glove
      : waypoint(p, [
          [0, ready],
          [catchAt * 0.52, ready],
          [catchAt - 0.014, reach],
          [catchAt, reach],
          [catchAt + 0.041, [reach[0], reach[1] - 0.028, reach[2] - 0.098]],
          [transfer, exchange],
          [toss, [0.25 * throwingSide, 1.25, -1.15]],
          [toss + 0.15, ready],
        ]);
  const throwing: Vec3 = pop?.release ?? [-throwingSide * 0.255, 1.635, -0.89];
  const safe: Vec3 = [-throwingSide * 0.285, 0.515, -1.26];
  const hand =
    pop && p >= transfer
      ? pop.hand
      : waypoint(p, [
          [0, safe],
          [catchAt + 0.03, safe],
          [transfer, exchange],
          [transfer + 0.078, [-0.39 * throwingSide, 1.69, -1.48]],
          [toss, throwing],
          [toss + 0.055, [0.06 * throwingSide, 1.29, -0.86]],
          [toss + 0.18, safe],
        ]);
  const receiver: HandTargets =
    returning || stealing
      ? {
          glove,
          throwing: hand,
          squeeze: clamp01((p - catchAt) / 0.021) * clamp01((transfer + 0.02 - p) / 0.039),
        }
      : { glove: ready, throwing: safe };
  if (pop?.feet.load) receiver.pop = pop.feet;
  let ball: Vec3;
  if (play.intentionalWalk || play.kind === "shift" || play.kind === "substitution")
    ball = windup.hand;
  else if (pitch <= RELEASE) {
    windup.hands.holding = "throwing";
    ball = windup.hand;
  } else if (pitch < PITCH_CONTACT) {
    const u = clamp01((pitch - RELEASE) / (PITCH_CONTACT - RELEASE));
    const t = u + 0.045 * u * (1 - u);
    const lift =
      play.pitchType === "curveball"
        ? 0.36
        : play.pitchType === "changeup"
          ? 0.22
          : high
            ? 0.105
            : 0.16;
    ball = arc(windup.release, returning || stealing ? reach : CONTACT, {
      progress: t,
      height: lift,
    });
    const breakX =
      play.pitchType === "slider" ? 0.15 : play.pitchType === "curveball" ? 0.068 : -0.042;
    ball[0] += side(pitcher) * breakX * 4 * t * (1 - t);
  } else if (!returning && !stealing) ball = [...CONTACT];
  else if (p <= transfer) {
    receiver.holding = "glove";
    ball = glove;
  } else if (p <= toss) {
    receiver.holding = "throwing";
    ball = hand;
  } else if (stealing) {
    const [x, , z] = BASES[play.stealBase ?? 2];
    ball = arc(throwing, [x, 1.35, z], {
      progress: (p - toss) / (ATTEMPT.catch - toss),
      height: 1.72,
    });
  } else if (p < RETURN_CATCH)
    ball = arc(throwing, windup.returned, {
      progress: (p - toss) / (RETURN_CATCH - toss),
      height: 1.17,
    });
  else {
    windup.hands.holding = "glove";
    ball = windup.mitt;
  }
  const start = stealing ? 0.451 : transfer;
  const returningThrow = (returning || stealing) && p > start && p < toss + 0.18;
  const motionProgress =
    p <= toss
      ? 0.58 * clamp01((p - start) / (toss - start))
      : 0.58 + 0.42 * clamp01((p - toss) / 0.18);
  return {
    ball,
    pitcher: windup.hands,
    pitch,
    stretch,
    step: windup.step,
    catcher: receiver,
    pop,
    returningThrow,
    motionProgress,
  };
}
