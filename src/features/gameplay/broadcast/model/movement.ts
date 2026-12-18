import { initialBall, isSteal, PITCH_CONTACT, RELEASE, sampleBattery } from "./battery";
import { clamp01, HOME, MOUND } from "./field";
import { pose } from "./pose";
import { finalFrame } from "./postgame";
import { batterPose, runnerDestinations, runnerPose } from "./running";
import { sidelineActors, waiting } from "./sideline";
import { sampleSubstitution } from "./substitutions";
import { defensiveFrame } from "./trajectory";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastPlayer,
  BroadcastSnapshot,
} from "./types";

export function sampleBroadcastIdle(snapshot: BroadcastSnapshot): BroadcastFrame {
  if (snapshot.gameOver && snapshot.victoryLine?.length) return finalFrame(snapshot);
  return {
    players: [...snapshot.players.map(waiting), ...sidelineActors(snapshot, 0)],
    ball: initialBall(snapshot.players),
    phase: "reset",
  };
}

function defensePose(
  play: BroadcastPlay,
  player: BroadcastPlayer,
  progress: number,
  battery: ReturnType<typeof sampleBattery>,
): AnimatedPlayer {
  if (player.role === "pitcher")
    return pose(player, {
      hands: battery.pitcher,
      position: battery.step,
      motion:
        play.intentionalWalk || isSteal(play) ? "idle" : battery.stretch ? "stretch" : "pitch",
      motionProgress:
        progress <= RELEASE
          ? (progress / RELEASE) * 0.58
          : 0.58 + ((progress - RELEASE) / (0.52 - RELEASE)) * 0.42,
      facing: HOME,
    });
  if (player.role === "catcher")
    return pose(player, {
      motion: battery.returningThrow ? "throw" : "receive",
      motionProgress: battery.returningThrow ? battery.motionProgress : progress,
      hands: battery.catcher,
      facing: MOUND,
    });
  return pose(player);
}

/** Stateless visual sampling; safe to call at any frame rate, seek, or discard. */
export function sampleBroadcastPlay(play: BroadcastPlay, progress: number): BroadcastFrame {
  const p = clamp01(progress);
  if (p >= 1 || play.kind === "other") return sampleBroadcastIdle(play.after);
  if (play.kind === "shift" || play.kind === "substitution") return sampleSubstitution(play, p);
  const battery = sampleBattery(play, p);
  const defense = defensiveFrame(play, p, battery.ball);
  const destinations = runnerDestinations(play);
  return {
    players: [
      ...play.before.players.map((player) => {
        if (player.role === "runner") {
          const actor = runnerPose(play, player, p, destinations);
          if (
            destinations.get(player.id) === 4 &&
            (actor.motion === "run" || actor.motion === "walk")
          )
            actor.runningHome = true;
          return actor;
        }
        if (player.role === "batter") return batterPose(play, player, p);
        if (player.role === "umpire") {
          const foul = play.kind === "foul";
          const start = foul ? 0.67 : play.kind === "strikeout" ? 0.55 : PITCH_CONTACT + 0.02;
          const strike = ["called-strike", "swinging-strike", "strikeout"].includes(play.kind);
          const span = foul ? 1 - start : 0.21;
          return pose(player, {
            motion:
              p <= start || p >= start + span
                ? "idle"
                : foul
                  ? "foul-call"
                  : strike
                    ? "call"
                    : "idle",
            motionProgress: (p - start) / span,
          });
        }
        return defense.fielders.get(player.id) ?? defensePose(play, player, p, battery);
      }),
      ...sidelineActors(play.before, p),
    ],
    ball: defense.ball,
    phase: p < PITCH_CONTACT ? "pitch" : p < 0.52 ? "contact" : "field",
  };
}
