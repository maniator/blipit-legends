import { BROADCAST_REALISTIC_PACE_MS } from "@feat/gameplay/broadcast/pacingConstants";
import type { State } from "@feat/gameplay/context/gameStateTypes";

import {
  ATTEMPT,
  attemptDuration,
  attemptPhase,
  attemptTime,
  FLIGHT_END,
  GLOVE_CLOSE,
  isAttempt,
  PITCH_CONTACT,
  RELEASE,
} from "./actionClock";
import { broadcastEventKey } from "./eventKey";
import { RELAY_CATCH, TAG_CONTACT } from "./fielding";
import { flyoutTiming, phaseAfterContact, timeAfterContact } from "./postContact";
import type { BroadcastPlay, BroadcastSnapshot } from "./types";

type GameSituation = Pick<State, "inning" | "atBat" | "score" | "gameOver">;

/** Shared by the live commentary feed and projected 3D snapshots. */
export function playTransition(before: GameSituation, after: GameSituation) {
  return {
    halfChanged: before.inning !== after.inning || before.atBat !== after.atBat,
    walkOff:
      !before.gameOver &&
      after.gameOver &&
      before.atBat === 1 &&
      before.inning >= 9 &&
      after.score[1] > before.score[1] &&
      after.score[1] > after.score[0],
  };
}

/**
 * The latest structured event already contains its authoritative outcome and
 * exact pre/post state (including when React batches a substitution and pitch).
 * Never read, interpret, or classify the wording of a play-by-play announcement.
 */
export function deriveBroadcastPlay(
  previous: BroadcastSnapshot | null,
  current: BroadcastSnapshot,
): BroadcastPlay | null {
  const event = current.event;
  if (
    !previous ||
    !event ||
    previous.gameId !== current.gameId ||
    previous.event?.sequence === event.sequence ||
    previous.gameOver ||
    event.after.gameId !== current.gameId ||
    event.after.pitchKey !== current.pitchKey ||
    event.after.inning !== current.inning ||
    event.after.atBat !== current.atBat ||
    event.before.teams.some((team, index) => team !== current.teams[index])
  )
    return null;

  const { before, after, outcome, sequence } = event;
  return {
    eventKey: broadcastEventKey(after.gameId, after.teams, sequence),
    before,
    after,
    kind: outcome.kind,
    substitution: outcome.kind === "substitution" ? outcome : undefined,
    substitutionRole: event.substitutionRole,
    pitchType: "pitchType" in outcome ? outcome.pitchType : undefined,
    contact: "contact" in outcome ? outcome.contact : "fly",
    swung: "contact" in outcome || ("swung" in outcome && outcome.swung),
    bunt: "bunt" in outcome ? outcome.bunt : undefined,
    sacrificeBunt: "sacrificeBunt" in outcome ? outcome.sacrificeBunt : undefined,
    forceBase: "forceBase" in outcome ? outcome.forceBase : undefined,
    ...playTransition(before, after),
    intentionalWalk: outcome.kind === "walk" && outcome.intentional,
    stealBase: "targetBase" in outcome ? outcome.targetBase : undefined,
  };
}

/** Structural timing input shared by the typed simulation outcome and 3D play. */
export type BroadcastTimingOutcome = Pick<BroadcastPlay, "kind"> & {
  pitchType?: BroadcastPlay["pitchType"];
  contact?: BroadcastPlay["contact"];
  substitution?: BroadcastPlay["substitution"] | "batter" | "pitcher";
  substitutionRole?: BroadcastPlay["substitutionRole"];
  forceBase?: 1 | 2 | 3;
  intentional?: boolean;
  intentionalWalk?: boolean;
  walkOff?: boolean;
  scoreChanged?: boolean;
  /** A live runner will reach a new base after a catch or force. */
  runnerAdvance?: boolean;
  halfChanged?: boolean;
  gameOver?: boolean;
};

const complexity: Record<BroadcastPlay["kind"], number> = {
  ball: 0.58,
  "called-strike": 0.58,
  "swinging-strike": 0.62,
  strikeout: 0.8,
  foul: 0.75,
  walk: 1.35,
  single: 1.15,
  double: 1.62,
  triple: 2.17,
  "home-run": 3.26,
  groundout: 1.05,
  flyout: flyoutTiming("fly").durationScale,
  "fielder-choice": 1.12,
  "double-play": 1.3,
  steal: 0.9,
  "caught-stealing": 0.95,
  shift: 0.5,
  substitution: 0.75,
  other: 0.5,
};

const intentional = (outcome?: BroadcastTimingOutcome) =>
  outcome?.kind === "walk" && (outcome.intentionalWalk || outcome.intentional);

function durationScale(outcome?: BroadcastTimingOutcome) {
  if (intentional(outcome)) return 1.08;
  if (outcome?.kind === "flyout") return flyoutTiming(outcome.contact).durationScale;
  if (outcome?.kind === "substitution") {
    const change = outcome.substitution;
    const role =
      outcome.substitutionRole ?? (typeof change === "string" ? change : change?.substitution);
    if (role === "pitcher" || role === "defense") return 1.8;
    if (role === "runner") return 1.1;
    if (role === "batter") return 1.4;
  }
  return complexity[outcome?.kind ?? "ball"] ?? complexity.ball;
}

/** Live action has one physical clock. Slow adds time between pitches via
 * broadcastRest. Only replay deliberately stretches a delivery. */
export function broadcastPlayDuration(speed: number, outcome?: BroadcastTimingOutcome): number {
  if (speed <= 150 || !Number.isFinite(speed)) return 0;
  if (speed < BROADCAST_REALISTIC_PACE_MS) return Math.min(speed * 0.96, 4200);
  if (outcome && isAttempt(outcome.kind)) return attemptDuration(outcome.kind);
  const factor = durationScale(outcome);
  return Math.round(
    BROADCAST_REALISTIC_PACE_MS * (outcome?.walkOff ? Math.max(factor, 1.4) : factor),
  );
}

function realisticPitch(speed: number, outcome?: BroadcastTimingOutcome) {
  return (
    speed >= BROADCAST_REALISTIC_PACE_MS &&
    !intentional(outcome) &&
    !["steal", "caught-stealing", "shift", "substitution", "other"].includes(outcome?.kind ?? "")
  );
}

/** Actual pitching time should not stretch with a home run or extra-base hit.
 * Only the post-contact action window scales with the complexity of the play. */
function pitchMoments(outcome?: BroadcastTimingOutcome) {
  // Illustrative flight times only. The simulation does not supply radar readings.
  const flight = { fastball: 423, slider: 460, changeup: 481, curveball: 510 };
  const flightMs = outcome?.pitchType ? flight[outcome.pitchType] : 450;
  return { releaseMs: 1100, contactMs: 1100 + flightMs };
}

export function broadcastElapsedAtProgress(
  speed: number,
  outcome: BroadcastTimingOutcome | undefined,
  progress: number,
): number {
  const duration = broadcastPlayDuration(speed, outcome);
  const p = Math.max(0, Math.min(1, progress));
  if (duration && outcome && isAttempt(outcome.kind))
    return (duration * attemptTime(outcome.kind, p)) / attemptDuration(outcome.kind);
  if (!duration || !realisticPitch(speed, outcome)) return p * duration;
  const { releaseMs, contactMs } = pitchMoments(outcome);
  if (p <= RELEASE) return (p / RELEASE) * releaseMs;
  if (p <= PITCH_CONTACT)
    return releaseMs + ((p - RELEASE) / (PITCH_CONTACT - RELEASE)) * (contactMs - releaseMs);
  return contactMs + timeAfterContact(outcome, p) * (duration - contactMs);
}

export function broadcastProgressAtElapsed(
  speed: number,
  outcome: BroadcastTimingOutcome | undefined,
  elapsed: number,
): number {
  const duration = broadcastPlayDuration(speed, outcome);
  if (!duration) return 1;
  const ms = Math.max(0, Math.min(duration, elapsed));
  if (ms === duration) return 1;
  if (outcome && isAttempt(outcome.kind))
    return attemptPhase(outcome.kind, (ms * attemptDuration(outcome.kind)) / duration);
  if (!realisticPitch(speed, outcome)) return ms / duration;
  const { releaseMs, contactMs } = pitchMoments(outcome);
  if (ms <= releaseMs) return (ms / releaseMs) * RELEASE;
  if (ms <= contactMs)
    return RELEASE + ((ms - releaseMs) / (contactMs - releaseMs)) * (PITCH_CONTACT - RELEASE);
  return phaseAfterContact(outcome, (ms - contactMs) / (duration - contactMs));
}

/** When the official event is visually recognizable; used by commentary, cues
 * and scoreboard timing rather than parsing narration or recomputing outcomes. */
export function broadcastOutcomeProgress(outcome: BroadcastTimingOutcome): number {
  if (intentional(outcome)) return 0;
  switch (outcome.kind) {
    case "shift":
    case "substitution":
    case "other":
      return 0;
    case "strikeout":
      return PITCH_CONTACT + 0.02;
    case "flyout":
      return FLIGHT_END + GLOVE_CLOSE;
    case "foul":
    case "home-run":
      return FLIGHT_END;
    case "groundout":
    case "fielder-choice":
      return outcome.forceBase === undefined ? 0.69 : 0.82;
    case "double-play":
      return RELAY_CATCH;
    case "single":
    case "double":
    case "triple":
      return 0.98;
    case "steal":
      return ATTEMPT.catch;
    case "caught-stealing":
      return TAG_CONTACT;
    default:
      return PITCH_CONTACT;
  }
}

/** The batter replaces the runner forced off first on a fielder's
 * choice, even when the same bases end up occupied. */
export function awaitsRunner(kind: BroadcastPlay["kind"], newlyOccupied: () => boolean) {
  return (
    kind === "fielder-choice" ||
    ((kind === "flyout" || kind === "groundout" || kind === "double-play") && newlyOccupied())
  );
}

export function pendingAdvance(play: BroadcastPlay) {
  return (
    !play.halfChanged &&
    awaitsRunner(play.kind, () =>
      play.after.players.some(
        (runner) =>
          runner.role === "runner" &&
          !play.before.players.some((p) => p.role === "runner" && p.base === runner.base),
      ),
    )
  );
}

/** The force is visible before the runner behind it arrives. Keep the
 * combination of outs and runners private until that second moment. */
export function hasLiveForce(play: BroadcastPlay) {
  return (
    play.forceBase !== undefined &&
    !play.after.gameOver &&
    !play.halfChanged &&
    play.after.outs > play.before.outs &&
    play.after.score.every((score, i) => score === play.before.score[i]) &&
    pendingAdvance(play)
  );
}

/** Some results are conclusive before the shot ends. The booth, crowd and
 * live scorebug can react together without starting the next matchup. */
export function hasLiveResult(play: BroadcastPlay) {
  return (
    play.kind === "home-run" ||
    hasLiveForce(play) ||
    ((play.kind === "flyout" || play.kind === "caught-stealing") &&
      play.halfChanged &&
      play.before.outs === 2 &&
      !play.walkOff &&
      play.before.score.every((runs, i) => runs === play.after.score[i]))
  );
}

/** Scoring, inning and final status are held until the play settles. */
export function broadcastRevealProgress(outcome: BroadcastTimingOutcome): number {
  if (outcome.scoreChanged || outcome.halfChanged || outcome.gameOver || outcome.walkOff) return 1;
  // A force or catch can precede the final touch by more than a second.
  if (outcome.runnerAdvance) return 0.98;
  return broadcastOutcomeProgress(outcome);
}

export function broadcastOutcomeDelay(speed: number, outcome: BroadcastTimingOutcome): number {
  return Math.round(broadcastElapsedAtProgress(speed, outcome, broadcastRevealProgress(outcome)));
}
