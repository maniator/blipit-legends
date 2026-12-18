import { PITCH_CONTACT } from "./actionClock";
import { clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND } from "./field";
import { pose } from "./pose";
import { teamSide, travel } from "./sideline";
import type { BroadcastPlay, BroadcastPlayer, FieldTransition, Vec3 } from "./types";

/** Stay above the catcher while the two defenses trade places. When the
 * next hitter changes sides the official steps into the new slot during
 * the break instead of changing position on the center frame. */
export function changePlateSlot(
  player: BroadcastPlayer,
  transition: FieldTransition,
  p: number,
  seconds: number,
) {
  const prior = transition.source?.players.find((a) => a.role === "umpire");
  const next = transition.snapshot.players.find((a) => a.role === "umpire");
  if (!prior || !next) return pose(player);
  const step = ((p - 0.5) * seconds) / 0.92 + 0.5;
  if (step > 0 && step < 1 && distanceXZ(prior.position, next.position) > 0.015)
    return travel(player, prior.position, next.position, step, "walk", 0, false, {
      start: 0.27,
      stop: 0.27,
      fromHeading: prior.heading,
      toHeading: next.heading,
    });

  const start = prior.motion === "reset-stance" ? prior.motionProgress : 0;
  const rise = clamp01((p * seconds) / 0.63);
  const set = clamp01(1 - ((1 - p) * seconds) / 0.72);
  const t = clamp01((seconds * p - 0.63) / (seconds - 1.35));
  return pose(player, {
    motion: "reset-stance",
    motionProgress: start + (0.14 - start) * rise + 0.64 * t + 0.22 * set,
    facing: [2.3 * Math.sin(2 * Math.PI * t), 0, MOUND[2]],
  });
}

/** Read the flight from behind the plate on both deep outs and home runs.
 * Only once the ball clears the wall is there no longer a possible throw
 * to defend. Keep the runner's lane to the dugout open on either side. */
export function watchDrive(play: BroadcastPlay, player: BroadcastPlayer, p: number) {
  const catcher = player.role === "catcher";
  if (
    (!catcher && player.role !== "umpire") ||
    (play.contact !== "deep" && play.kind !== "home-run")
  )
    return;
  const start = PITCH_CONTACT + (catcher ? 0.009 : 0.017);
  if (p <= start) return;
  const stand = clamp01((p - start) / 0.055);
  if (p <= 0.67 || play.kind !== "home-run")
    return pose(player, { motion: "reset-stance", motionProgress: stand * 0.14, facing: MOUND });

  const side = teamSide(play.before.atBat);
  const away: Vec3 = catcher ? [-side * 1.46, 0, -1.32] : [0, 0, -2.9];
  const end = catcher ? 0.702 : 0.693;
  const toward = headingTo(away, HOME);
  if (p < end)
    return travel(player, player.position, away, (p - 0.67) / (end - 0.67), "walk", 0, false, {
      start: 0.24,
      stop: 0.32,
      fromHeading: player.heading,
      toHeading: toward,
    });
  const watch = (p - end) / (1 - end);
  const target = interpolate(HOME, [3.4, 0, 4.8], Math.sin(Math.PI * watch));
  return pose(player, {
    position: away,
    motion: "reset-stance",
    motionProgress: 0.14 + 0.58 * watch,
    facing: target,
  });
}
