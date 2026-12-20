import { fnv1a } from "@storage/hash";

import { initialBall } from "./battery";
import { BASES, clamp01, distanceXZ, headingTo, interpolate, moundHeight } from "./field";
import { pose, turn } from "./pose";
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
  facing: Vec3,
  source?: BroadcastFrame,
) {
  const prior = source?.players.find((p) => p.team === player.team && p.id === player.id);
  const from = prior?.position ?? dugout(player.team, index % 2 === 0);
  const start = prior ? 0.55 + index * 0.05 : 0.26 + Math.floor(index / 2) * 0.44;
  if (elapsed < start) {
    if (!prior) return;
    const actor = pose(prior, {
      position: from,
      motion: "celebrate",
      facing: to,
      motionProgress:
        prior.motion === "celebrate"
          ? prior.motionProgress + ((1 - prior.motionProgress) * elapsed) / start
          : elapsed / start,
    });
    return turn(actor, prior.heading, actor.heading, elapsed / start);
  }
  const motion = distanceXZ(from, to) < 6 ? "walk" : "run";
  // A scorer already jogging down the exit lane must turn inside the
  // next runner. Keep the short approach straight for a teammate still
  // running through the plate as the play ends.
  const returning =
    prior?.role === "runner" &&
    (prior.motion === "walk" || (prior.runningHome && from[0] * teamSide(player.team) > 4));
  let lane = 0;
  if (prior?.role === "batter" && distanceXZ(from, BASES[2]) < 1) lane = 2.5;
  if (prior?.role === "runner") lane = returning ? 1.2 : -0.18;
  return travel(player, from, to, (elapsed - start) / (ready - start), motion, lane, false, {
    start: 0.08,
    stop: 0.16,
    bend: returning ? 0.6 : 0,
    fromHeading: headingTo(from, to),
    toHeading: headingTo(to, facing),
  });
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
      : 7.2 + cue.progress * 1.8;
  const offset = parseInt(fnv1a(roster[0].id), 16) % 3;
  const players: AnimatedPlayer[] = [];
  // Give both members of the first pair a shared arrival time even when
  // the hitter has to cover the full distance from second to the plate.
  const batter = !defense && source?.players.find((p) => p.role === "batter");
  const arrive = batter
    ? Math.min(5, Math.max(3.55, 0.55 + distanceXZ(batter.position, [0, 0, 2.95]) / 7.2))
    : 3.55;
  for (const [index, player] of roster.entries()) {
    const column = Math.floor(index / 2);
    const x = defense ? [0, -2.1, 2.1][column] : side * 2.1 * column;
    // Corner infielders approach from the plate side of the middle men.
    const direction = (index % 2 === 0 ? -1 : 1) * (defense && column ? -1 : 1);
    const z = center[2] + [0, 0.46, -0.22][column];
    const feet = z - direction * 0.45;
    const target: Vec3 = [x, moundHeight(x, feet), feet];
    const facing: Vec3 = [x, 0, z + direction];
    const ready = column === 0 ? arrive : 3.55 + column * 0.3;
    if (elapsed < ready) {
      const actor = approach(player, index, target, elapsed, ready, facing, source);
      if (actor) players.push(actor);
      continue;
    }
    // A pair needs a shared clock until the hands separate. From that
    // point each player can turn and react at their own pace.
    const duration = [1.34, 1.6, 1.89][column];
    const shake = clamp01((elapsed - ready) / duration);
    const paired = index % 2 === 1 || index + 1 < roster.length;
    if (!paired || shake >= 1) {
      const seed = parseInt(fnv1a(player.id), 16);
      const time =
        elapsed - ready - (paired ? duration : 0) - 0.24 * (index % 2) - (seed % 17) * 0.01;
      const celebration = (["wave", "pump", "nod"] as const)[(offset + index) % 3];
      const actor = pose(player, {
        position: target,
        facing,
        motion: "celebrate",
        hands: { celebration },
        motionProgress: time / (1.46 + ((seed >>> 8) % 80) * 0.01),
      });
      const angle = celebration === "nod" ? 0.14 : celebration === "pump" ? -0.32 : 0.63;
      players.push(
        turn(actor, actor.heading, actor.heading + angle * direction * side, time / 0.76),
      );
      continue;
    }
    const reach = Math.min(1, shake * 5, (1 - shake) * 5);
    const contact: Vec3 = [x, target[1] + 1.1 + 0.065 * Math.sin(4 * Math.PI * shake), z];
    const sideOfHand = player.handedness === "R" ? -1 : 1;
    const rest: Vec3 = [x + direction * sideOfHand * 0.25, target[1] + 0.87, target[2]];
    // The catcher stands up to shake the pitcher's hand.
    players.push(
      pose(player, {
        position: target,
        facing,
        motion: "celebrate",
        hands: { throwing: reach === 1 ? contact : interpolate(rest, contact, reach) },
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
