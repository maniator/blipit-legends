import { initialBall, isSteal, PITCH_CONTACT, RELEASE, sampleBattery } from "./battery";
import { clamp01, distanceXZ, HOME, interpolate, MOUND } from "./field";
import { directionPoint, pose, stride } from "./pose";
import { batterPose, runnerDestinations, runnerPose } from "./running";
import { defensiveFrame } from "./trajectory";
import type {
  AnimatedPlayer,
  BroadcastFrame,
  BroadcastPlay,
  BroadcastPlayer,
  BroadcastSnapshot,
  Vec3,
} from "./types";

export function sampleBroadcastIdle(snapshot: BroadcastSnapshot): BroadcastFrame {
  return {
    players: snapshot.players.map((p) =>
      pose(p, {
        motion:
          p.role === "batter"
            ? "prepare"
            : p.role === "catcher"
              ? "receive"
              : p.role === "runner"
                ? "lead"
                : "idle",
      }),
    ),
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

function transitionFrame(play: BroadcastPlay, p: number): BroadcastFrame {
  const previous = play.before.players;
  function dugout(player: BroadcastPlayer): Vec3 {
    return [player.team === 0 ? 25 : -25, 0, -5];
  }
  const players = play.after.players.map((player) => {
    const old = previous.find((other) => other.id === player.id);
    const from: Vec3 = old?.position ?? dugout(player);
    const moved = distanceXZ(from, player.position) > 0.2;
    return pose(player, {
      motion: moved ? "walk" : "idle",
      motionProgress: stride(from, interpolate(from, player.position, p), true),
      position: interpolate(from, player.position, p),
      facing: moved ? player.position : directionPoint(player),
    });
  });
  if (play.kind === "substitution") {
    for (const player of previous) {
      if (play.after.players.some((p) => p.id === player.id)) continue;
      const exit = dugout(player);
      const position = interpolate(player.position, exit, p);
      // Use the foul-side lane to clear the incoming player's path.
      position[2] -= 2.15 * Math.sin(p * Math.PI);
      players.push(
        pose(player, {
          motion: "walk",
          position,
          facing: exit,
          motionProgress: stride(player.position, position, true),
        }),
      );
    }
  }
  return { players, ball: initialBall(play.after.players), phase: "reset" };
}

/** Stateless visual sampling; safe to call at any frame rate, seek, or discard. */
export function sampleBroadcastPlay(play: BroadcastPlay, progress: number): BroadcastFrame {
  const p = clamp01(progress);
  if (p >= 1 || play.kind === "other") return sampleBroadcastIdle(play.after);
  if (play.kind === "shift" || play.kind === "substitution") return transitionFrame(play, p);
  const battery = sampleBattery(play, p);
  const defense = defensiveFrame(play, p, battery.ball);
  const destinations = runnerDestinations(play);
  return {
    players: play.before.players.map((player) => {
      if (player.role === "runner") return runnerPose(play, player, p, destinations);
      if (player.role === "batter") return batterPose(play, player, p);
      if (player.role === "umpire") {
        const foul = play.kind === "foul";
        const start = foul ? 0.67 : 0.55;
        const strike = ["called-strike", "swinging-strike", "strikeout"].includes(play.kind);
        return pose(player, {
          motion: p <= start ? "idle" : foul ? "foul-call" : strike ? "call" : "idle",
          motionProgress: (p - start) / (1 - start),
        });
      }
      return defense.fielders.get(player.id) ?? defensePose(play, player, p, battery);
    }),
    ball: defense.ball,
    phase: p < PITCH_CONTACT ? "pitch" : p < 0.52 ? "contact" : "field",
  };
}
