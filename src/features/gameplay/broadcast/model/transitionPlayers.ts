import { walkToCircle } from "./benchRoutes";
import { clamp01 } from "./field";
import { gateRoute, spaceGates } from "./gateSpacing";
import { changePlateSlot } from "./plateCrew";
import { depart, setInBox } from "./plateExchange";
import { pose } from "./pose";
import { dugout, onDeck, releaseBat, sidelinePose, teamSide, travel, waiting } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastPlayer,
  BroadcastSnapshot,
  FieldTransition,
  FieldTransitionCue,
} from "./types";

const atPlate = (p: BroadcastPlayer) => p.role === "batter" && p.slot !== "on-deck";
const roster = (state: BroadcastSnapshot) => [...state.players, ...(state.sideline ?? [])];

const changeSeconds = (transition: FieldTransition) =>
  transition.seventhInningStretch ? 18 : 11.5;
export function gateDelays(transition: FieldTransition) {
  const seconds = changeSeconds(transition);
  const leaving = transition.source?.players ?? [];
  const entering = roster(transition.snapshot);
  return {
    leaving: spaceGates(
      leaving,
      seconds,
      (i, t) => plateGroup(leaving[i], i, transition, t / seconds)?.position,
    ),
    entering: spaceGates(
      entering,
      seconds,
      (i, t) => plateGroup(entering[i], i, transition, 1 - t / seconds)?.position,
    ),
  };
}

function takeCircle(player: BroadcastPlayer, p: number) {
  const ready = waiting(player);
  if (p >= 0.97) return ready;
  if (p >= 0.76)
    return pose(player, {
      motion: "settle",
      motionProgress: (p - 0.76) / 0.21,
      facing: ready.facing,
    });
  return walkToCircle(player, { t: p / 0.76 });
}

export function introduceTeams(snapshot: BroadcastSnapshot, cue: FieldTransitionCue) {
  const actors = snapshot.players.map((player) => {
    if (!atPlate(player)) return waiting(player);
    const t = cue.phase === "lineup" ? cue.progress : 0;
    const actor =
      t >= 0.8
        ? setInBox(player, (t - 0.8) / 0.2)
        : travel(player, onDeck(player.team), player.position, t / 0.8, "run", 0.65, true, {
            start: 0.12,
            stop: 0.22,
            toHeading: 0,
          });
    cue.focus = actor.position;
    return actor;
  });
  for (const player of snapshot.sideline ?? []) {
    if (player.slot !== "on-deck") actors.push(sidelinePose(player, cue.progress));
    else if (cue.phase === "lineup" && cue.progress > 0.27)
      actors.push(takeCircle(player, (cue.progress - 0.27) / 0.73));
  }
  return actors;
}

function plateGroup(
  player: BroadcastPlayer,
  index: number,
  transition: FieldTransition,
  p: number,
) {
  if (player.role === "umpire")
    return changePlateSlot(player, transition, p, changeSeconds(transition));
  if (player.slot === "dugout" || player.slot === "in-hole") return sidelinePose(player, p);
  const seconds = changeSeconds(transition);
  const gate = dugout(player.team);
  if (player.role === "on-deck") {
    if (p >= 0.72) return takeCircle(player, (p - 0.72) / 0.28);
    const time = p * seconds;
    if (time >= 2.9) return;
    const walk = travel(player, player.position, gate, (time - 0.75) / 2.15, "walk", 0, true, {
      start: 0.16,
    });
    return time < 0.75 ? releaseBat(player, player, walk.heading, time / 0.75) : walk;
  }
  if (p < 0.5) return depart(transition.source!.players[index], p, seconds, transition);
  if (p < 0.55) return;
  const t = (p - 0.55) / 0.28;
  return t >= 1
    ? setInBox(player, (p - 0.83) / 0.16)
    : travel(player, gate, player.position, t, "run", -1.4 * teamSide(player.team), true, {
        start: 0.09,
        stop: 0.19,
        toHeading: 0,
      });
}

/** Stagger the two gates and follow the actual fielders from their final
 * play positions. The crowd cutaway covers the middle of long outfield trips. */
export function changeEnds(
  transition: FieldTransition,
  cue: FieldTransitionCue,
  p: number,
): AnimatedPlayer[] {
  const { snapshot, source } = transition;
  const seconds = changeSeconds(transition);
  const outgoing = p < 0.5;
  const people = outgoing ? (source?.players ?? []) : roster(snapshot);
  const time = seconds * (outgoing ? p : 1 - p);
  const players: AnimatedPlayer[] = [];
  for (const [index, player] of people.entries()) {
    const route = gateRoute(player, index);
    if (!route) {
      const actor = plateGroup(player, index, transition, p);
      if (actor) players.push(actor);
      continue;
    }
    const cutaway = cue.phase === "entertainment" || cue.phase === "stretch";
    if (cutaway && Math.abs(p - 0.5) < 0.013 + (index % 5) * 0.016) continue;
    const { gate, speed, duration, lane, ease } = route;
    const delay = transition.gateDelays?.[outgoing ? "leaving" : "entering"][index] ?? 0;
    const fraction = clamp01((time - delay) / duration);
    if (fraction >= 1) continue;
    if (fraction === 0) {
      players.push(outgoing ? source!.players[index] : waiting(player));
      continue;
    }
    players.push(
      outgoing
        ? travel(player, player.position, gate, fraction, speed > 3 ? "run" : "walk", lane, false, {
            start: ease,
            fromHeading: player.heading,
          })
        : travel(
            player,
            gate,
            player.position,
            1 - fraction,
            speed > 3 ? "run" : "walk",
            -lane,
            false,
            { stop: ease, toHeading: waiting(player).heading },
          ),
    );
  }
  return players;
}
