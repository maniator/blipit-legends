import { initialBall } from "./battery";
import { clamp01, distanceXZ, HOME, interpolate } from "./field";
import { pose } from "./pose";
import { dugout, teamSide, travel } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlayer,
  BroadcastSnapshot,
  FieldTransitionCue,
  Vec3,
} from "./types";

/** The teammates converge from their last positions. Reserves joining a
 * walk-off come through the two gates at staggered times. */
function approach(
  player: BroadcastPlayer,
  index: number,
  to: Vec3,
  elapsed: number,
  ready: number,
  source?: BroadcastFrame,
) {
  const prior = source?.players.find((p) => p.team === player.team && p.id === player.id);
  const from = prior?.position ?? dugout(player.team, index % 2 === 0);
  const start = prior ? 0.55 + index * 0.05 : 0.26 + Math.floor(index / 2) * 0.44;
  if (elapsed < start) {
    if (!prior) return;
    return pose(prior, {
      position: from,
      motion: "celebrate",
      facing: dugout(player.team),
      motionProgress:
        prior.motion === "celebrate"
          ? prior.motionProgress + ((1 - prior.motionProgress) * elapsed) / start
          : elapsed / start,
    });
  }
  const motion = distanceXZ(from, to) < 6 ? "walk" : "run";
  return travel(player, from, to, (elapsed - start) / (ready - start), motion);
}

/** Pair actual winning players. Both bare palms reach the same target
 * using the rig's existing hand constraints, with no ball possession. */
export function postgamePlayers(
  snapshot: BroadcastSnapshot,
  cue: FieldTransitionCue,
  source?: BroadcastFrame,
): AnimatedPlayer[] {
  const roster = snapshot.victoryLine;
  if (!roster?.length) return snapshot.players.map((player) => pose(player));
  const winner = roster[0].team;
  const side = teamSide(winner);
  const defense = roster[0].slot === "P";
  const center: Vec3 = defense ? [0, 0, 15] : [2.1 * side, 0, 2.5];
  const reaction = cue.phase === "celebration";
  const elapsed = reaction
    ? cue.progress * 3.15
    : cue.phase === "handshake"
      ? 3.15 + cue.progress * 4.05
      : 7.2;
  const players: AnimatedPlayer[] = [];
  for (const [index, player] of roster.entries()) {
    const column = Math.floor(index / 2);
    const x = defense ? [0, -2.1, 2.1][column] : side * 2.1 * column;
    // Corner infielders approach from the plate side of the middle men.
    const direction = (index % 2 === 0 ? -1 : 1) * (defense && column ? -1 : 1);
    const target: Vec3 = [x, 0, center[2] - direction * 0.45];
    const facing: Vec3 = [x, 0, center[2] + direction];
    const ready = 3.55 + column * 0.3;
    if (elapsed < ready) {
      const actor = approach(player, index, target, elapsed, ready, source);
      if (actor) players.push(actor);
      continue;
    }
    const shake = clamp01((elapsed - ready) / 1.7);
    const paired = index % 2 === 1 || index + 1 < roster.length;
    if (!paired || shake >= 1) {
      players.push(
        pose(player, {
          position: target,
          facing: HOME,
          motion: "celebrate",
          motionProgress: cue.phase === "final" ? 0.5 + 0.22 * cue.progress : 0.45,
        }),
      );
      continue;
    }
    const reach = Math.min(1, shake * 5, (1 - shake) * 5);
    const contact: Vec3 = [x, 1.1 + 0.065 * Math.sin(4 * Math.PI * shake), center[2]];
    const rest: Vec3 = [x - direction * 0.25, 0.87, target[2]];
    // The catcher stands up to shake the pitcher's hand.
    players.push(
      pose(player, {
        position: target,
        facing,
        motion: "celebrate",
        hands: { throwing: interpolate(rest, contact, reach) },
      }),
    );
  }
  cue.focus = reaction ? (players[0]?.position ?? center) : center;
  if (reaction && source) {
    for (const player of source.players) {
      if (player.team === winner && roster.some((p) => p.id === player.id)) continue;
      const action = player.team === winner && player.role !== "umpire" ? "celebrate" : "idle";
      players.push(
        pose(player, {
          facing: player.facing,
          motion: action,
          motionProgress: cue.progress * 0.75,
        }),
      );
    }
  }
  return players;
}

export function finalFrame(snapshot: BroadcastSnapshot): BroadcastFrame {
  const transition: FieldTransitionCue = { kind: "postgame", phase: "final", progress: 1 };
  return {
    phase: "reset",
    players: postgamePlayers(snapshot, transition),
    transition,
    ball: initialBall(snapshot.players),
  };
}
