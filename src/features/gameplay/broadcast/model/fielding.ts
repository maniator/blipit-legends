import { ATTEMPT } from "./actionClock";
import { airCatch } from "./airCatch";
import { waypoint } from "./battery";
import { type Assignment, GATHER_POSE, relative, RETURN_STEP, stance } from "./defensiveStance";
import { BASES, clamp01, distanceXZ, headingTo, interpolate } from "./field";
import { easeBetween } from "./pitchMotion";
import { pose } from "./pose";
import { followCatch, originOf, pursuit } from "./pursuit";
import { slideHands } from "./slideHands";
import { coverScoop, throwHands } from "./throwHands";
import type { AnimatedPlayer, BroadcastPlay, HandTargets, PlayerMotion } from "./types";

export const TAG_CONTACT = ATTEMPT.tag;
// The pivot releases at .88. At Realistic the 90-foot relay takes
// ~0.81 s, leaving ~0.27 s before the batter reaches first.
export const RELAY_CATCH = 0.955;
export { type Assignment, releasePoint } from "./defensiveStance";
const progress = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));

export function fieldPlayer(a: Assignment, p: number, play: BroadcastPlay): AnimatedPlayer {
  const { player, catchAt, pocket, motion, releaseAt, tag, cutoffAt } = a;
  const feet = stance(a);
  const { plant, direction, facing, sign } = feet;
  // Transfer weight to the back leg, stride at the target, then let
  // the hips travel over the lead cleat after the ball has left.
  const returning = (a.run || feet.sidearm) && releaseAt && p > catchAt;
  const gather = releaseAt ? progress(p, catchAt, releaseAt) : 0;
  const finish = releaseAt ? progress(p, releaseAt, releaseAt + (returning ? 0.035 : 0.1)) : 0;
  const step = returning
    ? RETURN_STEP * easeBetween(gather, 0.32, 1) + 0.38 * finish * (2 - finish)
    : 0;
  plant[0] += step * Math.sin(direction);
  plant[2] += step * Math.cos(direction);
  // A relay infielder steps toward the outfield after release, clearing the
  // base for a held runner. Neither the throw origin nor its timing changes.
  if (a.base && releaseAt) plant[2] += 1.35 * progress(p, releaseAt, releaseAt + 0.1);
  if (tag) {
    // Open the knees outside the sliding lane. As the mitt sweeps
    // towards the runner, keep the near knee clear of the helmet.
    const sweep = easeBetween(p, ATTEMPT.catch, ATTEMPT.catch + 0.05);
    const clear =
      0.09 * (1 - sweep) +
      (0.36 - distanceXZ(pocket, tag)) * 0.53 * sweep +
      0.208 * progress(p, TAG_CONTACT, 0.977);
    plant[0] += a.base === 2 ? -clear : clear;
    plant[2] += clear;
  }
  const arrival = catchAt - (motion === "dive" ? 0.096 : tag ? 0.117 : a.base ? 0.055 : 0.048);
  const origin = originOf(player);
  const through =
    !a.base && !cutoffAt && (motion === "catch" || motion === "slide" || motion === "dive");
  const route = pursuit(play, {
    player,
    p,
    destination: plant,
    facing,
    arrive:
      cutoffAt ?? (a.run ? arrival : tag ? catchAt - 0.08 : a.base ? catchAt - 0.022 : catchAt),
    through,
  });
  const defense: NonNullable<AnimatedPlayer["defense"]> = { role: a.base ? "cover" : "pursuit" };
  if (tag) {
    // Set wide for the incoming throw, then hand the bend over to the
    // tag pose. The mitt still follows the recorded ball arrival.
    defense.ready =
      1.65 *
      easeBetween(p, arrival, catchAt - 0.028) *
      (1 - easeBetween(p, ATTEMPT.catch, ATTEMPT.catch + 0.062));
  }
  const position = route.position;
  if (cutoffAt) {
    defense.role = "cutoff";
    defense.signal = progress(p, cutoffAt - 0.06, cutoffAt) * (1 - progress(p, cutoffAt, arrival));
    if (p >= cutoffAt) route.motion = "idle";
  }
  if (p < arrival && distanceXZ(origin, plant) > 0.18) {
    return { ...route, defense };
  }
  if (through && motion === "catch") return airCatch(a, route, feet, p);

  const caught = p >= catchAt;
  const throwing = releaseAt !== undefined && p > catchAt;
  const tagging = tag && p > catchAt;
  const exchange = releaseAt ? catchAt + (releaseAt - catchAt) * 0.38 : Infinity;
  const turn = releaseAt
    ? returning
      ? easeBetween(gather, 0, 0.819)
      : gather
    : tag
      ? progress(p, ATTEMPT.catch, TAG_CONTACT)
      : 0;
  const rotate = tag ? headingTo(plant, tag) - sign * 0.32 : direction;
  const delta = Math.atan2(Math.sin(rotate - facing), Math.cos(rotate - facing));
  const heading = caught ? facing + delta * turn : route.heading;
  const squeeze = progress(p, catchAt, catchAt + 0.015);
  const hands: HandTargets = { squeeze };
  let action: PlayerMotion = motion;
  let phase = progress(p, arrival, catchAt) * 0.5;
  const reach = progress(p, arrival, catchAt);
  let glove = interpolate(
    relative(plant, facing, { height: 1, forward: 0.23, left: sign * 0.32 }),
    pocket,
    reach,
  );
  if (caught) glove = pocket;
  if (a.base && !a.tag) {
    defense.bag = BASES[a.base];
    if (a.base === 1) defense.stretch = reach * (1 - progress(p, catchAt + 0.015, catchAt + 0.085));
  }
  if (throwing) {
    const rising = motion === "field" && p < exchange;
    const arm = progress(p, motion === "field" ? exchange : catchAt, releaseAt);
    action = rising ? "field" : "throw";
    phase = rising
      ? returning
        ? 0.7 + (GATHER_POSE - 0.7) * progress(p, catchAt, exchange)
        : 0.5 + 0.5 * progress(p, catchAt, exchange)
      : arm * 0.58 + 0.42 * finish;
    if (returning && !rising) defense.returnStep = step;
    const transfer = throwHands(a, feet, { p, heading, exchange, releaseAt });
    glove = transfer.glove;
    hands.throwing = transfer.throwing;
    hands.squeeze = squeeze * (1 - progress(p, exchange, releaseAt));
  } else if (tagging) {
    action = "tag";
    const rise = progress(p, TAG_CONTACT, 0.995);
    phase = turn * 0.55 + rise * 0.45;
    glove = waypoint(p, [
      [ATTEMPT.catch, pocket],
      [TAG_CONTACT, tag],
      [0.957, relative(plant, heading, { height: 0.53, forward: 0.36, left: sign * 0.16 })],
      [0.976, relative(plant, heading, { height: 0.84, forward: 0.4, left: sign * 0.19 })],
      [0.995, relative(plant, heading, { height: 1.13, forward: 0.32, left: sign * 0.24 })],
    ]);
    hands.throwing = relative(plant, heading, {
      height: 1.19 - 0.56 * turn + rise * 0.42,
      forward: 0.26,
      left: -sign * 0.32,
    });
  } else if (motion === "slide") {
    if (caught) phase = 0.5 + 0.5 * progress(p, catchAt, catchAt + 0.25);
    glove = slideHands(a, hands, phase);
  } else if (caught) {
    // Allow a diving player time to absorb the landing and push up from
    // the grass while bringing the secured ball back toward the chest.
    const recover = progress(p, catchAt, catchAt + (motion === "dive" ? 0.28 : 0.15));
    phase = 0.5 + 0.5 * recover;
    glove = waypoint(recover, [
      [0, pocket],
      [0.22, relative(pocket, facing, { height: pocket[1] - 0.018, forward: -0.065 })],
      [1, relative(plant, facing, { height: 1.3, forward: 0.35, left: sign * 0.16 })],
    ]);
  }
  // The bare hand protects the pocket as the ball arrives. Hand off at
  // the exact same point used to start the relay, for either handedness.
  if ((a.run || feet.sidearm) && !throwing) {
    // The common approach below adds the runner's remaining offset
    // to both hands. Author the targets at the plant exactly once.
    const ready = relative(plant, heading, { height: 1.04, forward: 0.28, left: -sign * 0.29 });
    const cover = coverScoop(plant, heading, sign, pocket[1]);
    hands.throwing = interpolate(ready, cover, easeBetween(reach, 0, 0.9));
    if (caught) hands.throwing = interpolate(cover, ready, progress(p, catchAt, catchAt + 0.13));
  }
  if (motion === "catch" && !throwing && !tagging) {
    const reach = progress(p, arrival, catchAt);
    const cradle = releaseAt || tag ? 0 : progress(p, catchAt, catchAt + 0.12);
    hands.throwing = relative(position, facing, {
      height: 0.89 + 0.3 * reach + 0.13 * cradle,
      forward: 0.09 + 0.17 * reach + 0.035 * cradle,
      left: -sign * (0.29 - 0.24 * cradle),
    });
  }
  if (motion === "dive") {
    defense.diveStride = route.motionProgress;
    // Keep the free palm planted under the shoulder until the lead knee
    // clears the ground. Carry the secured ball in the other hand.
    const brace = relative(plant, facing, { height: 0.006, forward: 0.5, left: -sign * 0.32 });
    hands.brace = progress(phase, 0.35, 0.55) * (1 - progress(phase, 0.66, 0.78));
    hands.throwing = waypoint(phase, [
      [0, relative(plant, facing, { height: 0.93, forward: 0.2, left: -sign * 0.3 })],
      [0.2, relative(plant, facing, { height: 0.88, forward: 0.03, left: -sign * 0.44 })],
      [0.46, relative(plant, facing, { height: 0.23, forward: 0.42, left: -sign * 0.34 })],
      [0.56, brace],
      [0.66, brace],
      [0.75, relative(plant, facing, { height: 0.42, forward: 0.54, left: -sign * 0.31 })],
      [1, relative(plant, facing, { height: 0.88, forward: 0.24, left: -sign * 0.27 })],
    ]);
  }
  if (a.barehand) {
    const low = relative(plant, facing, { height: 0.77, forward: 0.2, left: -sign * 0.27 });
    const away = relative(plant, facing, { height: 0.6, forward: 0.23, left: sign * 0.36 });
    if (p <= exchange) {
      hands.throwing = caught ? glove : interpolate(low, pocket, reach);
      glove = away;
    } else {
      glove = interpolate(away, glove, progress(p, exchange, releaseAt!));
    }
  }
  hands.glove = glove;
  if (motion === "field" || tagging) hands.roll = Math.PI * clamp01((1.08 - glove[1]) / 0.72);
  if (caught && (!releaseAt || p <= releaseAt))
    hands.holding = !a.barehand && p <= exchange ? "glove" : "throwing";
  // Move the hands with the torso on the approach and the run-through.
  if (through && caught) {
    const [dx, , dz] = followCatch(origin, plant, progress(p, catchAt, catchAt + 0.062));
    // A diving torso loses speed to the grass well before a cleat slide.
    const coast = motion === "dive" ? 0.45 : 1;
    position[0] += coast * dx;
    position[2] += coast * dz;
  }
  if (!caught || through) {
    const dx = position[0] - plant[0],
      dz = position[2] - plant[2];
    hands.glove = [glove[0] + dx, glove[1], glove[2] + dz];
    if (hands.throwing && motion !== "catch") {
      hands.throwing = [hands.throwing[0] + dx, hands.throwing[1], hands.throwing[2] + dz];
    }
  }
  if (caught && a.base && (play.kind === "groundout" || play.kind === "fielder-choice")) {
    // Step back onto the infield after securing the force, so the hitter
    // can clip the outside edge of the bag without crossing the receiver.
    const clear = progress(p, catchAt + 0.01, 0.95);
    const retreat = clear * clear * (3 - 2 * clear);
    const dx = (a.base === 1 ? 0.29 : 0) * retreat;
    const dz = (a.base === 1 ? 0.29 : 0.8) * retreat;
    position[0] += dx;
    position[2] += dz;
    hands.glove = [glove[0] + dx, glove[1], glove[2] + dz];
    if (hands.throwing) {
      hands.throwing[0] += dx;
      hands.throwing[2] += dz;
    }
  }
  const actor = pose(player, {
    position,
    facing: relative(position, heading, { forward: 2 }),
    motion: action,
    motionProgress: phase,
    hands,
  });
  return { ...actor, defense };
}
