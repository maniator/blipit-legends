import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { ATTEMPT, isAttempt, RETURN_CATCH } from "./actionClock";
import { initialBall, PITCH_CONTACT, returnsToPitcher, sampleBattery } from "./battery";
import { receivingSet } from "./catcherThrow";
import { clearPickup } from "./clearPickup";
import { clamp01, distanceXZ, HOME, interpolate, MOUND } from "./field";
import { easeBetween, LANDING } from "./pitchMotion";
import { watchDrive } from "./plateCrew";
import { broadcastElapsedAtProgress } from "./play";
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
  const ball = initialBall(snapshot.players);
  // Both hands stay on the set between the catch and the next lift.
  // Breathing and the cap or grip routine still run over the resting pose.
  const players = snapshot.players.map((player) => {
    if (player.role === "pitcher")
      return pose(player, { facing: HOME, hands: { throwing: ball, glove: ball, squeeze: 1 } });
    const actor = waiting(player);
    if (player.role === "catcher") actor.hands = receivingSet(player.handedness === "L" ? -1 : 1);
    return actor;
  });
  return {
    players: [...players, ...sidelineActors(snapshot, 0)],
    ball,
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
      motion: play.intentionalWalk ? "idle" : battery.stretch ? "stretch" : "pitch",
      motionProgress: battery.delivery,
      facing: HOME,
    });
  if (player.role === "catcher")
    return pose(player, {
      motion: battery.returningThrow ? "throw" : "receive",
      motionProgress: battery.returningThrow ? battery.motionProgress : progress,
      hands: battery.catcher,
      position: battery.pop?.position,
      facing: battery.pop?.facing ?? MOUND,
    });
  return pose(player);
}

/** The pitcher takes the same three steps on a ball and a home run.
 * Spend extra live-ball time facing the plate down the slope. Do not
 * change the timing of any flight, possession, or defensive route. */
function pitcherRecovery(play: BroadcastPlay, p: number) {
  const contact = isAttempt(play.kind) ? ATTEMPT.receive : PITCH_CONTACT;
  const end = returnsToPitcher(play) ? RETURN_CATCH : 1;
  if (play.intentionalWalk || p <= contact || p >= end) return;
  const time = (phase: number) =>
    broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, phase);
  const now = time(p);
  const settle = clamp01((now - time(contact)) / 310);
  const walk = clamp01(1 - (time(end) - now) / 1550);
  return PITCH_CONTACT + 0.09 * settle + (end - 0.45) * walk;
}

/** Stateless visual sampling; safe to call at any frame rate, seek, or discard. */
export function sampleBroadcastPlay(play: BroadcastPlay, progress: number): BroadcastFrame {
  const p = clamp01(progress);
  if (p >= 1 || play.kind === "other") return sampleBroadcastIdle(play.after);
  if (play.kind === "shift" || play.kind === "substitution") return sampleSubstitution(play, p);
  const battery = sampleBattery(play, p, { recovery: pitcherRecovery(play, p) });
  const defense = defensiveFrame(play, p, battery.ball);
  const destinations = runnerDestinations(play);
  return {
    players: [
      ...play.before.players.map((player) => {
        if (player.role === "runner") {
          const actor = runnerPose(play, player, p, destinations);
          if (defense.collector && player.base && play.forceBase === player.base + 1)
            clearPickup(actor, defense.collector);
          if (
            play.kind === "flyout" &&
            play.before.outs < 2 &&
            p > 0.42 &&
            player.base &&
            distanceXZ(actor.position, player.position) < 1.15
          ) {
            actor.hands = { tagUp: { base: player.base, departing: actor.motion === "run" } };
          }
          if (
            destinations.get(player.id) === 4 &&
            (actor.motion === "run" || actor.motion === "walk")
          )
            actor.runningHome = true;
          return actor;
        }
        if (player.role === "batter") return batterPose(play, player, p, battery.crossing);
        if (player.role === "umpire" || player.role === "catcher") {
          const watching = watchDrive(play, player, p);
          if (watching && !defense.fielders.has(player.id)) return watching;
        }
        if (player.role === "umpire") {
          const foul = play.kind === "foul";
          const start = foul ? 0.67 : PITCH_CONTACT + 0.02;
          const strike = ["called-strike", "swinging-strike", "strikeout"].includes(play.kind);
          const span = foul ? 1 - start : play.kind === "strikeout" ? 0.27 : 0.21;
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
        const defender = defense.fielders.get(player.id);
        // A comebacker or a first-base cover can start before the pitcher
        // stands upright. Blend only the free running stride, never possession.
        if (
          player.role === "pitcher" &&
          defender?.defense &&
          defender.motion === "run" &&
          !defender.hands &&
          p < PITCH_CONTACT + 0.036
        ) {
          defender.defense.delivery = {
            progress: battery.delivery,
            weight: 1 - easeBetween(p, PITCH_CONTACT, PITCH_CONTACT + 0.036),
            hands: battery.pitcher,
          };
        }
        if (defender) return defender;
        const actor = defensePose(play, player, p, battery);
        if (player.role === "pitcher" && battery.delivery >= LANDING && !returnsToPitcher(play)) {
          // Read the actual flight or relay while holding the split stance.
          actor.defense = {
            role: "read",
            track: interpolate(defense.ball, HOME, easeBetween(battery.delivery, 0.87, 0.97)),
          };
        }
        return actor;
      }),
      ...sidelineActors(play.before, p),
    ],
    ball: defense.ball,
    phase: p < PITCH_CONTACT ? "pitch" : p < 0.52 ? "contact" : "field",
  };
}
