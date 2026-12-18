import { ATTEMPT } from "./actionClock";
import { waypoint } from "./battery";
import { type Assignment, relative, stance } from "./defensiveStance";
import { BASES, clamp01, distanceXZ, headingTo, interpolate } from "./field";
import { pose } from "./pose";
import { followCatch, originOf, pursuit } from "./pursuit";
import { slideHands } from "./slideHands";
import type { AnimatedPlayer, BroadcastPlay, HandTargets, PlayerMotion } from "./types";

export const TAG_CONTACT = ATTEMPT.tag;
// The pivot releases at .88. At Realistic the 90-foot relay takes
// ~0.81 s, leaving ~0.27 s before the batter reaches first.
export const RELAY_CATCH = 0.955;
export { type Assignment, releasePoint } from "./defensiveStance";
const progress = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));

export function fieldPlayer(a: Assignment, p: number, play: BroadcastPlay): AnimatedPlayer {
  const { player, catchAt, pocket, motion, releaseAt, tag } = a;
  const { plant, direction, release, facing, sign } = stance(a);
  // A relay infielder steps toward the outfield after release, clearing the
  // base for a held runner. Neither the throw origin nor its timing changes.
  if (a.base && releaseAt) plant[2] += 1.35 * progress(p, releaseAt, releaseAt + 0.1);
  if (tag && p > catchAt) {
    // Give the sliding helmet room when the mitt has to come back
    // over the bag. The step begins only after the throw arrives.
    const clear = (0.36 - distanceXZ(pocket, tag)) * 0.53 * progress(p, catchAt, catchAt + 0.05);
    plant[0] += a.base === 2 ? -clear : clear;
    plant[2] += clear;
  }
  const arrival = catchAt - (a.base ? 0.055 : 0.048);
  const origin = originOf(player);
  const through = !a.base && (motion === "catch" || motion === "slide");
  const route = pursuit(play, {
    player,
    p,
    destination: plant,
    facing,
    arrive: a.run ? arrival : a.base ? catchAt - 0.022 : catchAt,
    through,
  });
  const defense: NonNullable<AnimatedPlayer["defense"]> = { role: a.base ? "cover" : "pursuit" };
  const position = route.position;
  if (p < arrival && distanceXZ(origin, plant) > 0.18) {
    return { ...route, defense };
  }

  const caught = p >= catchAt;
  const throwing = releaseAt !== undefined && p > catchAt;
  const tagging = tag && p > catchAt;
  const exchange = releaseAt ? catchAt + (releaseAt - catchAt) * 0.38 : Infinity;
  const turn = releaseAt
    ? progress(p, catchAt, releaseAt)
    : tag
      ? progress(p, catchAt, TAG_CONTACT)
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
      ? 0.5 + 0.5 * progress(p, catchAt, exchange)
      : arm * 0.58 + 0.42 * progress(p, releaseAt, releaseAt + 0.1);
    const gather = relative(plant, heading, { height: 1.28, forward: 0.39 });
    glove = waypoint(p, [
      [catchAt, pocket],
      [exchange, gather],
      [releaseAt, relative(plant, direction, { height: 1.27, forward: 0.2, left: sign * 0.31 })],
    ]);
    hands.throwing = waypoint(p, [
      [
        catchAt,
        relative(plant, facing, {
          height: motion === "field" ? 0.7 : 1.19,
          forward: 0.26,
          left: -sign * 0.29,
        }),
      ],
      [exchange, gather],
      [
        catchAt + 0.63 * (releaseAt - catchAt),
        relative(plant, direction, { height: 1.68, forward: 0.08, left: -sign * 0.38 }),
      ],
      [releaseAt, release],
      [
        releaseAt + 0.056,
        relative(plant, direction, { height: 1.16, forward: 0.43, left: sign * 0.13 }),
      ],
      [
        releaseAt + 0.1,
        relative(plant, direction, { height: 1.03, forward: 0.17, left: -sign * 0.24 }),
      ],
    ]);
    hands.squeeze = squeeze * (1 - progress(p, exchange, releaseAt));
  } else if (tagging) {
    action = "tag";
    const rise = progress(p, TAG_CONTACT, 0.995);
    phase = turn * 0.55 + rise * 0.45;
    glove = waypoint(p, [
      [catchAt, pocket],
      [TAG_CONTACT, tag],
      [0.96, tag],
      [0.976, relative(plant, heading, { height: 0.78, forward: 0.42, left: sign * 0.19 })],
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
    // Keep the free palm planted under the shoulder until the lead knee
    // clears the ground. Carry the secured ball in the other hand.
    const brace = relative(plant, facing, { height: 0.006, forward: 0.5, left: -sign * 0.32 });
    hands.brace = progress(phase, 0.35, 0.55) * (1 - progress(phase, 0.66, 0.78));
    hands.throwing = waypoint(phase, [
      [0, relative(plant, facing, { height: 0.93, forward: 0.2, left: -sign * 0.3 })],
      [0.46, relative(plant, facing, { height: 0.14, forward: 0.75, left: -sign * 0.32 })],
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
    position[0] += dx;
    position[2] += dz;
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
