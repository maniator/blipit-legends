import { initialBall } from "./battery";
import { clamp01, distanceXZ, HOME } from "./field";
import { bullpen, dugout, sidelinePose, teamSide, travel, waiting } from "./sideline";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastPlayer,
  FieldTransitionCue,
  Vec3,
} from "./types";

const matches = (a: BroadcastPlayer, b: BroadcastPlayer) => a.id === b.id && a.team === b.team;

function entrance(player: BroadcastPlayer): Vec3 {
  if (player.role === "pitcher") return bullpen(player.team);
  return dugout(player.team, player.role === "fielder" || player.role === "runner");
}

/** Both players exist during the exchange. An absent lineup slot never
 * promotes a bench edit into a pitching or baserunning event. */
export function sampleSubstitution(play: BroadcastPlay, p: number): BroadcastFrame {
  const previous = [...play.before.players, ...(play.before.sideline ?? [])];
  const next = [...play.after.players, ...(play.after.sideline ?? [])];
  const change = play.kind === "substitution";
  const arriving = next.find((player) => !previous.some((old) => matches(old, player)));
  const role =
    play.substitutionRole ??
    (arriving?.role === "pitcher"
      ? "pitcher"
      : arriving?.role === "runner"
        ? "runner"
        : arriving?.role === "batter"
          ? "batter"
          : "defense");
  const leaving = change && p < 0.4;
  const transition: FieldTransitionCue = {
    kind: change ? "substitution" : "shift",
    phase: leaving ? "leaving" : "entering",
    progress: change ? (leaving ? p / 0.4 : (p - 0.4) / 0.6) : p,
    substitution: change ? role : undefined,
  };
  const players: AnimatedPlayer[] = next.map((player) => {
    const old = previous.find((prior) => matches(prior, player));
    const from = old?.position ?? entrance(player);
    const distance = distanceXZ(from, player.position);
    if (distance < 0.1) return player.role === "coach" ? sidelinePose(player, p) : waiting(player);
    const motion = distance > 18 && player.role !== "pitcher" ? "run" : "walk";
    const lane = !change ? 0 : player.role === "pitcher" ? -2.3 * teamSide(player.team) : 1.1;
    const actor = travel(player, from, player.position, p, motion, lane);
    if (!leaving && change && (!old || player.id === play.substitution?.playerInId))
      transition.focus = actor.position;
    return actor;
  });
  if (change) {
    for (const player of previous) {
      if (next.some((current) => matches(current, player))) continue;
      const exit = dugout(player.team, player.role === "fielder" || player.role === "runner");
      const motion =
        player.role === "pitcher" || distanceXZ(player.position, exit) < 18 ? "walk" : "run";
      const actor = travel(player, player.position, exit, clamp01(p), motion, 1.15);
      if (leaving) transition.focus = actor.position;
      players.push(actor);
    }
    transition.focus ??= play.substitution ? dugout(play.substitution.team) : HOME;
  }
  return { players, ball: initialBall(play.after.players), phase: "reset", transition };
}
