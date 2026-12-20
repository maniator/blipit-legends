import { fnv1a } from "@storage/hash";

import {
  ATTEMPT,
  attemptCatch,
  attemptTime,
  deliveryPhase,
  isAttempt,
  PITCH_CONTACT,
  RELEASE,
  RETURN_CATCH,
} from "./actionClock";
import { appearanceForId } from "./appearance";
import { catcherThrow, receivingSet } from "./catcherThrow";
import { clamp01, interpolate, waypoint } from "./field";
import { flightFraction, hittingPlan, throughPlate } from "./hitting";
import {
  capture,
  DELIVERY,
  deliveryOrigin,
  easeBetween,
  GATHER,
  pitchMotionProgress,
  throwingPath,
} from "./pitchMotion";
import { stealPocket } from "./stealContact";
import type { BroadcastPlay, BroadcastPlayer, HandTargets, Vec3 } from "./types";

export { PITCH_CONTACT, RELEASE, RETURN_CATCH };
export { CONTACT } from "./hitting";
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
const setPosition = (sign: number): Vec3 => [sign * 0.05, 1.64, 18.12];
export function initialBall(players: BroadcastPlayer[]): Vec3 {
  return setPosition(side(players.find((p) => p.role === "pitcher")));
}

/** Shared origin for pitchers who must field or cover a base after contact. */
export function pitcherStep(p: number) {
  return deliveryOrigin(pitchMotionProgress(p));
}

function delivery(
  pitcher: BroadcastPlayer | undefined,
  p: number,
  stretch: boolean,
  returning: boolean,
) {
  const sign = side(pitcher);
  const style = parseInt(fnv1a(pitcher?.id ?? ""), 16);
  const slot = (style % 5) * 0.022;
  // Eight gather rhythms from the existing visual identity. From the
  // stretch, stay on the rubber a little longer before the shorter lift.
  const delay = ((style >>> 23) & 7) * 0.005 + (stretch ? 0.026 : 0);
  const q = pitchMotionProgress(p, delay);
  const motion = capture(q);
  const step = deliveryOrigin(q, motion);
  const rise = stretch ? 0.06 : 0.12 + ((style >> 4) & 3) * 0.018;
  const arm = { sign, slot, build: appearanceForId(pitcher?.id ?? "") };
  const release = throwingPath(DELIVERY, arm);
  const set = setPosition(sign);
  // Match the glove arc to the shoulder line. A fixed high set sends
  // the wrist directly past the elbow pole on short, broad builds.
  const shoulder = (arm.build.height - 1.045) * 1.27;
  const gather: Vec3 = [sign * 0.08, 1.565 + rise + shoulder * (stretch ? 0.5 : 1), 18.12];
  const rest = waypoint(q, [
    [0, set],
    [GATHER, gather],
    [0.633, [-sign * 0.12, 1.09, step[2] - 0.69]],
    [0.72, [-sign * 0.25, 0.95, step[2] - 0.4]],
    [0.84, [sign * 0.26, 1.11, step[2] - 0.32]],
    [0.935, [sign * 0.22, 1.22, step[2] - 0.405]],
    [1, [sign * 0.22, 1.43, 18.082]],
  ]);
  const separate = easeBetween(q, GATHER, 0.33);
  const blend = separate * (1 - easeBetween(p, 0.192, 0.247));
  const hand = blend
    ? interpolate(rest, throwingPath(q, { ...arm, motion }), blend)
    : interpolate(rest, set, easeBetween(p, 0.89, 1));
  // Show a shoulder-high target on the last step back to the rubber.
  const returned: Vec3 = returning
    ? [-sign * 0.17, 1.78 + shoulder, 18.04]
    : [-sign * 0.17, 1.65, 17.99];
  const ready = waypoint(q, [
    [0, set],
    [GATHER, gather],
    [0.406, [-sign * 0.3, 1.68 + shoulder, 17.65]],
    [0.55, [-sign * 0.323, 1.335, step[2] - 0.433]],
    [0.626, [-sign * 0.276, 1.181, step[2] - 0.535]],
    [0.697, [-sign * 0.315, 1.03, step[2] - 0.46]],
    [0.84, [-sign * 0.24, 1.21, step[2] - 0.48]],
    [0.945, [-sign * 0.25, 1.37, step[2] - 0.38]],
    [1, returned],
  ]);
  // Bring both hands around the turning shoulder line before they
  // separate. As the stride opens, the glove leads and the ball trails.
  const turn = -sign * 0.36 * Math.sin(motion.shoulders);
  hand[0] += turn * (1 - separate);
  ready[0] += turn * (1 - easeBetween(q, 0.416, 0.551));
  ready[2] -= 0.287 * easeBetween(q, 0.27, 0.449) * (1 - easeBetween(q, 0.47, 0.62));
  const mitt = waypoint(p, [
    [0, ready],
    [RETURN_CATCH, ready],
    [0.935, [-sign * 0.15, returning ? 1.67 + 0.4 * shoulder : 1.62, 18.1]],
    [1, set],
  ]);
  const hands: HandTargets = {
    throwing: hand,
    glove: mitt,
    squeeze: 1 - easeBetween(q, GATHER, 0.284) + clamp01((p - RETURN_CATCH) / 0.023),
  };
  return { hands, hand, release, returned, mitt, step, progress: q };
}

interface BatteryOptions {
  recovery?: number;
}

export function sampleBattery(play: BroadcastPlay, p: number, { recovery }: BatteryOptions = {}) {
  const players = play.before.players;
  const pitcher = players.find((player) => player.role === "pitcher");
  const catcher = players.find((player) => player.role === "catcher");
  const throwingSide = side(catcher);
  const returning = returnsToPitcher(play);
  const stealing = isSteal(play);
  const stretch = players.some((player) => player.role === "runner");
  const pitch = play.intentionalWalk ? 0 : deliveryPhase(play, p);
  const windup = delivery(pitcher, recovery ?? pitch, stretch, returning);
  const outside = play.kind === "ball" || play.kind === "walk";
  const high = play.pitchType === "fastball";
  const lift =
    play.pitchType === "curveball"
      ? 0.36
      : play.pitchType === "changeup"
        ? 0.22
        : high
          ? 0.105
          : 0.16;
  const bend =
    side(pitcher) *
    (play.pitchType === "slider" ? 0.15 : play.pitchType === "curveball" ? 0.068 : -0.042);
  const strike =
    returning && !outside
      ? throughPlate(windup.release, hittingPlan(play).location, bend, lift)
      : undefined;
  const target: Vec3 = strike?.pocket ?? [throwingSide * 0.33, high ? 1.07 : 0.86, -1.005];
  const exchange: Vec3 = [-0.035 * throwingSide, 1.02, -1.01];
  // A steal starts with the runner's break. Gather, transfer and then
  // fire to the bag on the existing release beat.
  const catchAt = stealing ? ATTEMPT.receive : PITCH_CONTACT;
  const transfer = stealing ? ATTEMPT.transfer : 0.505;
  const toss = stealing ? ATTEMPT.throw : 0.655;
  const { glove: ready, throwing: safe } = receivingSet(throwingSide);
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
  if (returning || stealing) {
    const weight =
      easeBetween(p, catchAt - 0.095, catchAt - 0.014) *
      (1 - easeBetween(p, catchAt + 0.022, transfer));
    if (weight > 0) {
      // The final pitch tangent includes the drop and the horizontal
      // break. The catcher looks straight up the field along +Z.
      const [x, y, z] = windup.release;
      receiver.receive = {
        direction: [x - reach[0] + 4 * bend, y - reach[1] + 4 * lift, z - reach[2]],
        weight,
        lowPitch: 1 - easeBetween(reach[1], 0.62, 1.08),
      };
    }
  }
  const tossHeight = 1.17;
  if (returning) {
    const weight = easeBetween(windup.progress, 0.97, 0.992) * (1 - easeBetween(p, 0.903, 0.933));
    if (weight > 0) {
      // Face the final tangent of the toss, then give with it before
      // turning inward for the set. The pitcher looks down the -Z axis.
      const [x, y, z] = windup.returned;
      windup.hands.receive = {
        direction: [x - throwing[0], throwing[1] - y + 4 * tossHeight, z - throwing[2]],
        weight,
        lowPitch: 0,
        returnToss: true,
      };
    }
  }
  let ball: Vec3;
  if (play.intentionalWalk || play.kind === "shift" || play.kind === "substitution")
    ball = windup.hand;
  else if (pitch <= RELEASE) {
    windup.hands.holding = "throwing";
    ball = windup.hand;
  } else if (pitch < PITCH_CONTACT) {
    const u = clamp01((pitch - RELEASE) / (PITCH_CONTACT - RELEASE));
    const t = flightFraction(u);
    ball = arc(windup.release, returning || stealing ? reach : hittingPlan(play).location, {
      progress: t,
      height: lift,
    });
    ball[0] += bend * 4 * t * (1 - t);
  } else if (!returning && !stealing) ball = hittingPlan(play).location;
  else if (p <= transfer) {
    receiver.holding = "glove";
    ball = glove;
  } else if (p <= toss) {
    receiver.holding = "throwing";
    ball = hand;
  } else if (stealing) {
    const base = play.stealBase ?? 2;
    const arrival = attemptCatch(base);
    const seconds = (attemptTime(play.kind, arrival) - attemptTime(play.kind, toss)) / 1000;
    ball = arc(throwing, stealPocket(base), {
      progress: (p - toss) / (arrival - toss),
      height: (9.81 * seconds ** 2) / 8,
    });
  } else if (p < RETURN_CATCH)
    ball = arc(throwing, windup.returned, {
      progress: (p - toss) / (RETURN_CATCH - toss),
      height: tossHeight,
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
    crossing: strike?.crossing ?? PITCH_CONTACT,
    pitcher: windup.hands,
    pitch,
    delivery: windup.progress,
    stretch,
    step: windup.step,
    catcher: receiver,
    pop,
    returningThrow,
    motionProgress,
  };
}
