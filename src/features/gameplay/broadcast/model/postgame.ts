import { initialBall } from "./battery";
import { clamp01, distanceXZ, HOME, interpolate } from "./field";
import { pose } from "./pose";
import { dugout, travel } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastSnapshot,
  FieldTransitionCue,
  Vec3,
} from "./types";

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
  const homeFinish = winner === snapshot.atBat;
  const center: Vec3 = homeFinish ? [0, 0, 3.6] : [0, 0, 15];
  cue.focus = center;
  const elapsed =
    cue.phase === "celebration"
      ? cue.progress * 3.15
      : cue.phase === "handshake"
        ? 3.15 + cue.progress * 4.05
        : 7.2;
  const line = roster.slice(0, 8);
  const players = line.map((player, index) => {
    const column = Math.floor(index / 2);
    const x = (column - (Math.ceil(line.length / 2) - 1) / 2) * 1.95;
    const direction = index % 2 === 0 ? 1 : -1;
    const target: Vec3 = [x, 0, center[2] - direction * 0.55];
    const facing: Vec3 = [x, 0, center[2] + direction];
    const prior = source?.players.find((p) => p.team === winner && p.id === player.id);
    const origin = prior?.position ?? dugout(winner, index % 2 === 1);
    const distance = distanceXZ(origin, target);
    const ready = 3.55 + column * 0.3;
    if (elapsed < ready) {
      // Cut to the infield group as teammates arrive from outside the shot.
      const from = interpolate(target, origin, Math.min(1, (ready * 6.4) / Math.max(1, distance)));
      const t = clamp01(elapsed / ready);
      if (t < 0.23 && distance < 12)
        return pose(player, {
          position: from,
          motion: "celebrate",
          facing: center,
          motionProgress: t / 0.23,
        });
      const progress = distance < 12 ? (t - 0.23) / 0.77 : t;
      return travel(
        player,
        from,
        target,
        progress,
        distance < 7 ? "walk" : "run",
        direction * 0.45,
      );
    }
    const shake = clamp01((elapsed - ready) / 1.7);
    const paired = index % 2 === 1 || index + 1 < line.length;
    if (!paired || shake >= 1)
      return pose(player, {
        position: target,
        facing: HOME,
        motion: "celebrate",
        motionProgress: cue.phase === "final" ? 0.5 + 0.22 * cue.progress : 0.45,
      });
    const reach = Math.min(1, shake * 5, (1 - shake) * 5);
    const contact: Vec3 = [x, 1.1 + 0.065 * Math.sin(4 * Math.PI * shake), center[2]];
    const rest: Vec3 = [x - direction * 0.25, 0.87, target[2]];
    return pose(player, {
      position: target,
      facing,
      hands: { throwing: interpolate(rest, contact, reach) },
    });
  });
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
