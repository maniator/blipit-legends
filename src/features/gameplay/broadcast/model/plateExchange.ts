import { HOME_RUN_EXCHANGE_MS } from "../pacingConstants";
import { arriveInHole, circleSchedule, walkToCircle } from "./benchRoutes";
import { clamp01, distanceXZ, headingTo, HOME, MOUND } from "./field";
import { directionPoint, pose, stride, turn } from "./pose";
import {
  dugout,
  dugoutAisle,
  onDeck,
  releaseBat,
  sidelinePose,
  teamSide,
  travel,
  waiting,
} from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastPlayer,
  FieldTransition,
  FieldTransitionCue,
  Vec3,
} from "./types";

// Legacy anonymous identities name a bag. Match a runner who actually
// reached that bag in the just-finished play before looking at visual IDs.
function same(a: BroadcastPlayer, b: BroadcastPlayer) {
  if (a.team !== b.team) return false;
  if (a.anonymousRunner || b.anonymousRunner)
    return (
      (a.role === "runner" || a.role === "batter") &&
      (b.role === "runner" || b.role === "batter") &&
      distanceXZ(a.position, b.position) < 0.035
    );
  return a.id === b.id;
}
const phase = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));
const gateFor = (player: BroadcastPlayer) => dugout(player.team, player.position[2] > 10);
const exitSpeed = (player: AnimatedPlayer) => (player.hands?.carryBat ? 2.05 : 4.7);
const aisleSeconds = 1.14;
const turnRadius = 1.55;
const turnDistance = Math.PI * turnRadius;
const turnsAtFirst = (transition: FieldTransition, player: BroadcastPlayer) =>
  player.role === "batter" &&
  player.team === 0 &&
  (transition.play?.kind === "groundout" || transition.play?.kind === "double-play");

/** A retirement at first can mean crossing almost the entire infield. */
export function exchangeDuration(transition: FieldTransition) {
  let ms = transition.kind === "home-run" ? HOME_RUN_EXCHANGE_MS : 8900;
  for (const prior of transition.source?.players ?? []) {
    if (prior.role === "on-deck" || prior.slot === "in-hole" || prior.role === "coach") continue;
    const after = transition.snapshot.players.find((player) => same(player, prior));
    const distance =
      distanceXZ(prior.position, after?.position ?? gateFor(prior)) +
      (turnsAtFirst(transition, prior) ? turnDistance : 0);
    const speed = after ? 5.4 : exitSpeed(prior);
    ms = Math.max(ms, Math.ceil((distance / speed + (after ? 0.48 : aisleSeconds + 0.12)) * 1000));
  }
  return ms;
}

/** Release the free hand from the brim before taking a two-handed grip. */
export function setInBox(player: BroadcastPlayer, p: number, pitchKey = 0) {
  if (p >= 1) return waiting(player);
  // Repeat visits keep a hitter's handedness and grip but change the
  // amount of time spent checking the brim and settling into the stance.
  const rhythm = (player.number * 13 + pitchKey * 7) % 11;
  const end = 0.46 + rhythm * 0.014;
  const adjustment = p < end;
  const reach = p / end;
  const doubleTap = rhythm < 4 && reach > 0.34 && reach < 0.72;
  const actor = pose(player, {
    motion: adjustment ? "adjust-helmet" : "settle",
    motionProgress: adjustment
      ? reach - (doubleTap ? 0.235 * Math.sin((Math.PI * (reach - 0.34)) / 0.38) ** 2 : 0)
      : phase(p, end, 1),
    hands: adjustment ? { carryBat: true } : undefined,
  });
  return turn(actor, 0, player.heading, phase(p, end - 0.08, 0.89));
}

function arrive(
  player: BroadcastPlayer,
  prior: AnimatedPlayer | undefined,
  p: number,
  pitchKey: number,
  circle: ReturnType<typeof circleSchedule>,
) {
  if (player.role === "on-deck") {
    const prepared = prior?.slot === "in-hole" ? prior : undefined;
    // Wait for a returning runner at the near gate on the first-base side.
    const start = circle.busy
      ? circle.arrival - (prepared ? 0.327 : 0.137)
      : prepared
        ? player.team === 1
          ? 0.15
          : 0.035
        : 0.295;
    const { arrival, set, rehearsal, finish } = circle;
    if (p < start) return prepared;
    if (p < arrival) return walkToCircle(player, { prior: prepared, t: phase(p, start, arrival) });
    if (p < set) return pose(player, { motion: "settle", motionProgress: phase(p, arrival, set) });
    if (p > rehearsal && p < finish)
      return pose(player, { motion: "practice", motionProgress: phase(p, rehearsal, finish) });
    return waiting(player);
  }
  const from = prior?.position ?? onDeck(player.team);
  const start = 0.215;
  const end = 0.76;
  const lane = -1.5 * teamSide(player.team);
  if (p < start) {
    if (p < 0.02 && prior) return prior;
    if (p >= 0.135) {
      const heading = travel(player, from, player.position, 0, "walk", lane).heading;
      return releaseBat(
        player,
        prior ?? { ...player, position: from, heading: headingTo(from, MOUND) },
        heading,
        phase(p, 0.135, start),
      );
    }
    return pose(player, {
      position: from,
      motion: "practice",
      motionProgress: phase(p, 0.02, 0.135),
      facing: prior?.facing ?? MOUND,
    });
  }
  if (p < end)
    return travel(player, from, player.position, phase(p, start, end), "walk", lane, true, {
      start: 0.09,
      stop: 0.15,
      toHeading: 0,
    });
  return setInBox(player, phase(p, end, 0.99), pitchKey);
}

/** Return the defense to its assigned spots, then let the plate crew
 * stand, look around and crouch as the incoming hitter plants their feet. */
function reset(
  player: BroadcastPlayer,
  prior: AnimatedPlayer,
  time: number,
  seconds: number,
  index: number,
) {
  const distance = distanceXZ(prior.position, player.position);
  const speed = distance > 11 ? 5.4 : 1.85;
  const start = 0.16 + (index % 4) * 0.075;
  if (player.role === "runner" && distance < 0.015) {
    const settled = waiting(player);
    if (prior.motion === "lead") return settled;
    // A runner who just arrived takes two measured steps around
    // the pad during the existing exchange.
    const t = clamp01(time / (prior.hands?.arrival ? 1.56 : 0.95));
    if (t === 1) return settled;
    if (prior.hands?.arrival) {
      const pivot = pose(player, {
        motion: "lead",
        hands: { arrival: { base: prior.hands.arrival.base, turn: t } },
      });
      // Square the shoulders just before the outside cleat comes down.
      return time < 1.4
        ? turn(pivot, prior.heading, settled.heading, time / 1.4)
        : { ...pivot, heading: settled.heading, facing: settled.facing };
    }
    const pivot = pose(player, { motion: "walk", motionProgress: t / 2 });
    pivot.strideWeight = 0.24 * Math.sin(Math.PI * t);
    return turn(pivot, prior.heading, settled.heading, t);
  }
  if (time < start) return prior;
  const elapsed = time - start;
  const duration = distance > 0.015 ? Math.max(1.9, distance / speed) : 0;
  if (elapsed < duration) {
    const ease = Math.min(0.37, Math.max(0.15, 0.85 / duration));
    // A pitcher covering first and the regular first baseman are
    // frequently returning along opposite sides of the same lane.
    const lane = player.role === "pitcher" && distance > 12 ? 1.6 : 0;
    return travel(
      player,
      prior.position,
      player.position,
      elapsed / duration,
      speed > 3 ? "run" : "walk",
      lane,
      false,
      { start: ease, stop: ease, fromHeading: prior.heading, toHeading: waiting(player).heading },
    );
  }
  if (player.role === "runner") return waiting(player);
  const t = phase(time, start + duration, seconds - 0.08);
  if (t >= 1) return waiting(player);
  const facing = directionPoint(player);
  facing[0] += (index % 2 ? -1 : 1) * Math.sin(Math.PI * t) * 0.37;
  // The plate crew already stood up to clear the scoring path. Don't
  // snap them back into the squat at the end of their return steps.
  const standing =
    prior.motion === "reset-stance" && (player.role === "catcher" || player.role === "umpire");
  return pose(player, {
    motion: "reset-stance",
    motionProgress: standing ? 0.14 + 0.86 * t : t,
    facing,
  });
}

export function depart(
  player: AnimatedPlayer,
  p: number,
  seconds: number,
  transition: FieldTransition,
) {
  const homer = transition.kind === "home-run";
  const hitter = player.role === "batter";
  const hold = homer && hitter ? 0.12 : 0;
  if (p < hold) {
    const actor = pose(player, {
      position: HOME,
      motion: "celebrate",
      motionProgress: player.motionProgress + (1 - player.motionProgress) * (p / hold),
      facing: dugout(player.team),
    });
    return turn(actor, player.heading, actor.heading, phase(p, 0, hold * 0.5));
  }
  const gate = gateFor(player);
  // Scorers ahead of the hitter reach the narrow gate in order, leaving
  // time to step down into the dugout before the following runner arrives.
  const scoring = player.role === "runner" && player.runningHome;
  const gateTime = (homer ? 2 : 2.55) + 0.55 * (3 - (player.base ?? 1));
  const speed = scoring ? distanceXZ(player.position, gate) / gateTime : exitSpeed(player);
  let covered = (p - hold) * seconds * speed;
  let from = player.position;
  if (turnsAtFirst(transition, player)) {
    // Run through first and arc into foul territory before turning back
    // across the diamond, clear of the fielder still holding the bag.
    const angle = Math.PI * clamp01(covered / turnDistance);
    const [x, , z] = from;
    from = [x - turnRadius * Math.sin(angle), 0, z - turnRadius * (1 - Math.cos(angle))];
    if (covered < turnDistance) {
      const facing: Vec3 = [from[0] - Math.cos(angle), 0, from[2] - Math.sin(angle)];
      const actor = pose(player, {
        position: from,
        facing,
        motion: "run",
        motionProgress: (player.motionProgress + stride(HOME, [covered, 0, 0])) % 1,
      });
      return turn(actor, player.heading, actor.heading, covered / 1.8);
    }
    covered -= turnDistance;
  }
  const length = Math.max(1, distanceXZ(from, gate));
  const progress = covered / length;
  const inside = (covered - length) / (speed * aisleSeconds);
  if (inside >= 1) return;
  const side = teamSide(player.team);
  const cross = hitter && player.position[0] * side < 0 && player.position[2] < 1;
  // Round the field side of the on-deck circle after touching home.
  const lane =
    (homer || scoring ? 2.25 : cross ? -0.85 : player.position[2] < 0 ? 1.45 : -1.55) * side;
  const arc = turnsAtFirst(transition, player);
  const continuing = arc || (player.motion === "run" && player.strideWeight !== 0);
  const fromHeading = arc ? Math.PI / 2 : homer && hitter ? headingTo(HOME, gate) : player.heading;
  const weightIn = Math.min(0.24, (0.7 * speed) / Math.max(1, distanceXZ(from, gate)));
  const actor = travel(
    player,
    from,
    gate,
    progress,
    speed < 3 ? "walk" : "run",
    lane,
    player.hands?.carryBat,
    {
      start: continuing ? 0 : weightIn,
      bend: cross ? -2.05 * side : scoring && !homer && side > 0 ? Math.max(0, -from[0] - 0.55) : 0,
      fromHeading,
      strideOffset: continuing ? (player.motionProgress + (arc ? turnDistance / 9.15 : 0)) % 1 : 0,
    },
  );
  const far = player.position[2] > 10;
  if (inside >= 0) {
    const position = dugoutAisle(player.team, far, inside);
    const heading = dugoutAisle(player.team, far, inside + 0.02);
    const step = pose(player, {
      position,
      facing: heading,
      motion: "walk",
      hands: actor.hands,
      motionProgress: (actor.motionProgress + stride(gate, position, true)) % 1,
    });
    step.position[1] = 0.095;
    return step;
  }
  const approach = progress > 0.65 && covered > length - 1.7;
  if (approach) {
    const outside = headingTo(gate, dugoutAisle(player.team, far, 0.02));
    const lead = Math.min(1.7, 0.35 * length);
    const t = clamp01(1 - (length - covered) / lead);
    actor.position[1] = 0.095 * t * t;
    return turn(actor, actor.heading, outside, t);
  }
  return continuing ? turn(actor, fromHeading, actor.heading, progress / weightIn) : actor;
}

export function introduceHitter(
  transition: FieldTransition,
  cue: FieldTransitionCue,
  p: number,
  seconds: number,
) {
  const { snapshot, source } = transition;
  const previous = source?.players ?? [];
  const current = [...snapshot.players, ...(snapshot.sideline ?? [])];
  const actors: AnimatedPlayer[] = [];
  const hitter = previous.find((actor) => actor.role === "batter");
  const circle = circleSchedule(transition.play);
  for (const [index, player] of current.entries()) {
    const prior = previous.find((actor) => same(actor, player));
    if (player.role === "batter" || player.role === "on-deck") {
      const actor = arrive(player, prior, p, snapshot.pitchKey, circle);
      if (!actor) continue;
      if (player.role === "batter" && cue.phase === "entering") cue.focus = actor.position;
      actors.push(actor);
    } else if (player.slot === "in-hole") {
      const incoming = prior
        ? waiting(player)
        : arriveInHole(player, { p, carryBat: snapshot.pitchKey % 2 === 0 });
      if (incoming) actors.push(incoming);
    } else if (player.role === "coach") actors.push(sidelinePose(player, p));
    else actors.push(prior ? reset(player, prior, p * seconds, seconds, index) : waiting(player));
  }
  for (const prior of previous) {
    if (current.some((player) => same(player, prior))) continue;
    const actor = depart(prior, p, seconds, transition);
    if (!actor) continue;
    // The home camera stays on the scorer. Clear the discarded bat only
    // on the cut to the next hitter so it never blinks out on the dirt.
    if (cue.phase === "celebration" && prior.role === "batter" && prior.hands?.boxExit)
      actor.hands = { ...actor.hands, boxExit: prior.hands.boxExit };
    // A new anonymous occupant can reuse this runner's old base key.
    // Keep the retired runner's neutral appearance on a separate route.
    const reused =
      actor.anonymousRunner &&
      current.some((player) => player.id === actor.id && player.team === actor.team);
    actors.push(reused ? { ...actor, id: actor.id + ":departing" } : actor);
  }
  if (hitter && cue.phase !== "entering")
    cue.focus = actors.find((p) => same(p, hitter))?.position ?? gateFor(hitter);
  return actors;
}
