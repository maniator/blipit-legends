import { clamp01, distanceXZ, HOME } from "./field";
import { pose } from "./pose";
import { dugout, onDeck, sidelinePose, teamSide, travel, waiting } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastPlayer,
  BroadcastSnapshot,
  FieldTransition,
  FieldTransitionCue,
} from "./types";

const same = (a: BroadcastPlayer, b: BroadcastPlayer) => a.id === b.id && a.team === b.team;
const atPlate = (p: BroadcastPlayer) => p.role === "batter" && p.slot !== "on-deck";
const roster = (state: BroadcastSnapshot) => [...state.players, ...(state.sideline ?? [])];

export function introduceTeams(snapshot: BroadcastSnapshot, cue: FieldTransitionCue) {
  const actors = snapshot.players.map((player) => {
    if (!atPlate(player)) return waiting(player);
    const t = cue.phase === "lineup" ? cue.progress : 0;
    cue.focus = player.position;
    return t >= 0.95
      ? waiting(player)
      : travel(player, onDeck(player.team), player.position, t / 0.95, "run", 0.65);
  });
  for (const player of snapshot.sideline ?? []) {
    if (player.slot !== "on-deck") actors.push(sidelinePose(player, cue.progress));
    else if (cue.phase === "lineup" && cue.progress > 0.27)
      actors.push(
        travel(player, dugout(player.team), player.position, (cue.progress - 0.27) / 0.73, "walk"),
      );
  }
  return actors;
}

/** Stagger the two gates and follow the actual fielders from their final
 * play positions. The crowd cutaway covers the middle of long outfield trips. */
export function changeEnds(
  transition: FieldTransition,
  cue: FieldTransitionCue,
  p: number,
): AnimatedPlayer[] {
  const { snapshot, source, seventhInningStretch } = transition;
  const seconds = seventhInningStretch ? 18 : 11.5;
  const outgoing = p < 0.5;
  const people = outgoing ? (source?.players ?? []) : roster(snapshot);
  const time = seconds * (outgoing ? p : 1 - p);
  const players: AnimatedPlayer[] = [];
  for (const [index, player] of people.entries()) {
    if (player.role === "umpire") {
      players.push(waiting(player));
      continue;
    }
    const far = player.role === "fielder" || player.role === "runner";
    const gate = dugout(player.team, far);
    const length = distanceXZ(player.position, gate);
    const speed = length > 30 ? 6.8 : length > 13 ? 4.7 : 2.1;
    const elapsed = Math.max(0, time - (index % 4) * 0.17);
    const fraction = clamp01((elapsed * speed) / Math.max(0.1, length));
    if (fraction >= 1) continue;
    if (fraction === 0) {
      players.push(outgoing ? source!.players[index] : waiting(player));
      continue;
    }
    const lane = ((index % 3) - 1) * Math.min(1.5, length / 6);
    players.push(
      outgoing
        ? travel(player, player.position, gate, fraction, speed > 3 ? "run" : "walk", lane)
        : travel(player, gate, player.position, 1 - fraction, speed > 3 ? "run" : "walk", -lane),
    );
  }
  return players;
}

export function introduceHitter(
  transition: FieldTransition,
  cue: FieldTransitionCue,
  p: number,
): AnimatedPlayer[] {
  const { snapshot, source } = transition;
  const previous = source?.players ?? [];
  const current = roster(snapshot);
  const homer = transition.kind === "home-run";
  const duration = homer ? 4.2 : 2.5;
  const actors = current.map((player) => {
    const prior = previous.find((actor) => same(actor, player));
    if (player.role === "coach") return sidelinePose(player, p);
    if (atPlate(player) || player.slot === "on-deck") {
      const deck = player.slot === "on-deck";
      const from = prior?.position ?? (deck ? dugout(player.team) : onDeck(player.team));
      const start = deck ? (homer ? 0.67 : 0.36) : homer ? 0.5 : 0.08;
      const t = clamp01((p - start) / (0.98 - start));
      const actor =
        t >= 1
          ? waiting(player)
          : t > 0
            ? travel(player, from, player.position, t, deck ? "walk" : "run", 0.7)
            : (prior ?? pose(player, { position: from }));
      if (cue.phase === "entering" && !deck) cue.focus = actor.position;
      return actor;
    }
    if (!prior || distanceXZ(prior.position, player.position) < 0.2) return waiting(player);
    const metres = distanceXZ(prior.position, player.position);
    const t = clamp01(Math.min(p / 0.9, (p * duration * 7.5) / metres));
    return t === 1
      ? waiting(player)
      : travel(player, prior.position, player.position, t, metres > 6 ? "run" : "walk");
  });
  for (const player of previous) {
    if (current.some((next) => same(player, next))) continue;
    const hitter = atPlate(player);
    const hold = homer && hitter ? 0.33 : 0;
    if (hitter && cue.phase !== "entering") cue.focus = player.position;
    if (hold && p < hold) {
      actors.push(
        pose(player, {
          position: HOME,
          motion: "celebrate",
          motionProgress: p / hold,
          facing: dugout(player.team),
        }),
      );
      continue;
    }
    const gate = dugout(player.team, player.position[2] > 10);
    const length = distanceXZ(player.position, gate);
    const progress = clamp01(((p - hold) * duration * 5.5) / Math.max(1, length));
    if (progress >= 1) continue;
    // A hitter leaving from the opposite box passes behind the plate
    // umpire and the catcher instead of cutting through their feet.
    const side = teamSide(player.team);
    const cross = hitter && player.position[0] * side < 0 && player.position[2] < 1;
    const actor = travel(
      player,
      player.position,
      gate,
      progress,
      "run",
      (cross ? -3.8 : -1.2) * side,
    );
    if (hitter && cue.phase !== "entering") cue.focus = actor.position;
    actors.push(actor);
  }
  return actors;
}
