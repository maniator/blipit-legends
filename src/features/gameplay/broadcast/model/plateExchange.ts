import { clamp01, distanceXZ, HOME, interpolate, MOUND } from "./field";
import { directionPoint, pose, stride } from "./pose";
import { dugout, onDeck, sidelinePose, teamSide, travel, waiting } from "./sideline";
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
const turnRadius = 1.55;
const turnDistance = Math.PI * turnRadius;
const turnsAtFirst = (transition: FieldTransition, player: BroadcastPlayer) =>
  player.role === "batter" &&
  player.team === 0 &&
  (transition.play?.kind === "groundout" || transition.play?.kind === "double-play");

/** A retirement at first can mean crossing almost the entire infield. */
export function exchangeDuration(transition: FieldTransition) {
  let ms = transition.kind === "home-run" ? 9900 : 8900;
  for (const prior of transition.source?.players ?? []) {
    if (prior.role === "on-deck" || prior.role === "coach") continue;
    const after = transition.snapshot.players.find((player) => same(player, prior));
    const distance =
      distanceXZ(prior.position, after?.position ?? gateFor(prior)) +
      (turnsAtFirst(transition, prior) ? turnDistance : 0);
    const speed = after ? 5.4 : exitSpeed(prior);
    ms = Math.max(ms, Math.ceil((distance / speed + 0.48) * 1000));
  }
  return ms;
}

/** Release the free hand from the brim before taking a two-handed grip. */
export function setInBox(player: BroadcastPlayer, p: number) {
  if (p >= 1) return waiting(player);
  const adjustment = p < 0.5;
  const forward: Vec3 = [player.position[0], 0, player.position[2] + 1];
  const facing = interpolate(forward, directionPoint(player), phase(p, 0.42, 0.89));
  return pose(player, {
    facing,
    motion: adjustment ? "adjust-helmet" : "settle",
    motionProgress: adjustment ? p * 2 : (p - 0.5) * 2,
    hands: adjustment ? { carryBat: true } : undefined,
  });
}

function arrive(player: BroadcastPlayer, prior: AnimatedPlayer | undefined, p: number) {
  const deck = player.role === "on-deck";
  const from = prior?.position ?? (deck ? dugout(player.team) : onDeck(player.team));
  const start = deck ? 0.34 : 0.18;
  const end = deck ? 0.56 : 0.76;
  if (p < start) {
    if (deck) return;
    if (p < 0.02 && prior) return prior;
    return pose(player, {
      position: from,
      motion: "practice",
      motionProgress: phase(p, 0.02, start),
      facing: prior?.facing ?? MOUND,
    });
  }
  if (p < end)
    return travel(
      player,
      from,
      player.position,
      phase(p, start, end),
      "walk",
      (deck ? 0.9 : -1.5) * teamSide(player.team),
      true,
    );
  if (!deck) return setInBox(player, phase(p, end, 0.99));
  if (p < 0.62)
    return pose(player, { facing: MOUND, motion: "settle", motionProgress: phase(p, end, 0.62) });
  if (p < 0.81)
    return pose(player, {
      facing: MOUND,
      motion: "practice",
      motionProgress: phase(p, 0.62, 0.81),
    });
  return sidelinePose(player, p);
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
  if (player.role === "runner" && distance < 0.015) return waiting(player);
  if (time < start) return prior;
  const elapsed = time - start;
  if (distance > 0.015 && elapsed < distance / speed)
    return travel(
      player,
      prior.position,
      player.position,
      (elapsed * speed) / distance,
      speed > 3 ? "run" : "walk",
    );
  if (player.role === "runner") return waiting(player);
  const t = phase(time, start + distance / speed, seconds - 0.08);
  if (t >= 1) return waiting(player);
  const facing = directionPoint(player);
  facing[0] += (index % 2 ? -1 : 1) * Math.sin(Math.PI * t) * 0.37;
  return pose(player, { motion: "reset-stance", motionProgress: t, facing });
}

function depart(player: AnimatedPlayer, p: number, seconds: number, transition: FieldTransition) {
  const homer = transition.kind === "home-run";
  const hitter = player.role === "batter";
  const hold = homer && hitter ? 0.19 : 0;
  if (p < hold)
    return pose(player, {
      position: HOME,
      motion: "celebrate",
      motionProgress: p / hold,
      facing: dugout(player.team),
    });
  const gate = gateFor(player);
  const speed = exitSpeed(player);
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
      return pose(player, {
        position: from,
        facing,
        motion: "run",
        motionProgress: stride(HOME, [covered, 0, 0]),
      });
    }
    covered -= turnDistance;
  }
  const progress = covered / Math.max(1, distanceXZ(from, gate));
  if (progress >= 1) return;
  const side = teamSide(player.team);
  const cross = hitter && player.position[0] * side < 0 && player.position[2] < 1;
  const lane = (cross ? -3.8 : homer ? -2.35 : -1.55) * side;
  return travel(
    player,
    from,
    gate,
    progress,
    speed < 3 ? "walk" : "run",
    lane,
    player.hands?.carryBat,
  );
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
  for (const [index, player] of current.entries()) {
    const prior = previous.find((actor) => same(actor, player));
    if (player.role === "batter" || player.role === "on-deck") {
      const actor = arrive(player, prior, p);
      if (!actor) continue;
      if (player.role === "batter" && cue.phase === "entering") cue.focus = actor.position;
      actors.push(actor);
    } else if (player.role === "coach") actors.push(sidelinePose(player, p));
    else actors.push(prior ? reset(player, prior, p * seconds, seconds, index) : waiting(player));
  }
  for (const prior of previous) {
    if (current.some((player) => same(player, prior))) continue;
    const actor = depart(prior, p, seconds, transition);
    if (!actor) continue;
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
