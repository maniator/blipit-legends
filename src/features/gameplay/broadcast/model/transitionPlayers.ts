import { clamp01, distanceXZ } from "./field";
import { setInBox } from "./plateExchange";
import { dugout, onDeck, sidelinePose, teamSide, travel, waiting } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastPlayer,
  BroadcastSnapshot,
  FieldTransition,
  FieldTransitionCue,
} from "./types";

const atPlate = (p: BroadcastPlayer) => p.role === "batter" && p.slot !== "on-deck";
const roster = (state: BroadcastSnapshot) => [...state.players, ...(state.sideline ?? [])];

export function introduceTeams(snapshot: BroadcastSnapshot, cue: FieldTransitionCue) {
  const actors = snapshot.players.map((player) => {
    if (!atPlate(player)) return waiting(player);
    const t = cue.phase === "lineup" ? cue.progress : 0;
    const actor =
      t >= 0.8
        ? setInBox(player, (t - 0.8) / 0.2)
        : travel(player, onDeck(player.team), player.position, t / 0.8, "run", 0.65, true);
    cue.focus = actor.position;
    return actor;
  });
  for (const player of snapshot.sideline ?? []) {
    if (player.slot !== "on-deck") actors.push(sidelinePose(player, cue.progress));
    else if (cue.phase === "lineup" && cue.progress > 0.27)
      actors.push(
        travel(
          player,
          dugout(player.team),
          player.position,
          (cue.progress - 0.27) / 0.73,
          "walk",
          0,
          true,
        ),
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
    // Stagger the long outfield journeys underneath the crowd cutaway.
    // Nearer players remain on screen right up to their own gate.
    const cutaway = cue.phase === "entertainment" || cue.phase === "stretch";
    if (cutaway && Math.abs(p - 0.5) < 0.013 + (index % 5) * 0.016) continue;
    const far = player.role === "fielder" || player.role === "runner";
    const gate = dugout(player.team, far);
    if (!outgoing && player.role === "batter") {
      const t = (p - 0.55) / 0.28;
      if (t >= 0)
        players.push(
          t >= 1
            ? setInBox(player, (p - 0.83) / 0.16)
            : travel(player, gate, player.position, t, "run", -1.4 * teamSide(player.team), true),
        );
      continue;
    }
    const length = distanceXZ(player.position, gate);
    const speed = length > 30 ? 6.8 : length > 13 ? 4.7 : 2.1;
    const delay = player.slot === "dugout" ? 0 : (index % 4) * 0.17;
    const elapsed = Math.max(0, time - delay);
    const fraction = clamp01((elapsed * speed) / Math.max(0.1, length));
    if (fraction >= 1) continue;
    if (fraction === 0) {
      players.push(outgoing ? source!.players[index] : waiting(player));
      continue;
    }
    const cross =
      player.role === "batter" &&
      player.position[0] * teamSide(player.team) < 0 &&
      player.position[2] < -2;
    const lane = cross
      ? -3.8 * teamSide(player.team)
      : ((index % 3) - 1) * Math.min(1.5, length / 6);
    const carry =
      player.role === "on-deck" ||
      (player.role === "batter" && (!outgoing || transition.play?.kind === "strikeout"));
    players.push(
      outgoing
        ? travel(player, player.position, gate, fraction, speed > 3 ? "run" : "walk", lane, carry)
        : travel(
            player,
            gate,
            player.position,
            1 - fraction,
            speed > 3 ? "run" : "walk",
            -lane,
            carry,
          ),
    );
  }
  return players;
}
