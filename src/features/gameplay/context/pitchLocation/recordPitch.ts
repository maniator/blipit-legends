import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";
import { peekSeed } from "@shared/utils/rng";

import type { GameAction, State } from "../gameStateTypes";
import {
  resolveEffectiveBatterSide,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "../handednessMatchup";
import type { BattedBallType } from "../pitchSimulation";
import { computeFatigueFactor } from "../pitchSimulation";
import { resolveBatterPlayerId } from "../resolveBatterPlayerId";
import { ZERO_MODS } from "../resolvePlayerMods";
import { locatePitch } from "./locatePitch";
import { createPitchStream } from "./pitchStream";
import type { PitchRecord, RecordedPitchOutcome } from "./types";

interface PitchPayload {
  swung?: boolean;
  pitchType?: OldPitchType;
  battedBallType?: BattedBallType;
}

/** What the action did to the pitch, or null when the action is not a pitch (steals included). */
const pitchOutcome = (
  before: State,
  action: GameAction,
  after: State,
): RecordedPitchOutcome | null => {
  switch (action.type) {
    case "hit":
    case "bunt_attempt":
      return "in_play";
    case "foul":
      return "foul";
    case "intentional_walk":
      return "intentional_walk";
    case "strike":
      return (action.payload as PitchPayload | undefined)?.swung
        ? "swinging_strike"
        : "called_strike";
    case "wait":
      // Strike three resets the count, so it shows in the strikeout log instead.
      return after.strikes > before.strikes ||
        after.strikeoutLog.length > before.strikeoutLog.length
        ? "called_strike"
        : "ball";
    default:
      return null;
  }
};

/**
 * Describes the pitch that `action` throws, with its location. Pure: the same pitch gives
 * the same record however often it is asked for, so a handler may call this to learn where
 * the ball was before it resolves the play, and `recordPitch` will store the same answer.
 *
 * `before` is the state as the action found it; `after` may already show the next batter.
 */
export const describePitch = (
  before: State,
  action: GameAction,
  outcome: RecordedPitchOutcome,
): PitchRecord => {
  const { pitchType = null, battedBallType = null } = (action.payload ?? {}) as PitchPayload;
  const { balls, strikes, atBat: battingTeam } = before;
  const pitchKey = before.pitchKey ?? 0;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  const slot = before.batterIndex[battingTeam];
  // Same fallback as resolvePitch: an unknown player bats and throws right.
  const lineupId = before.lineupOrder?.[battingTeam]?.[slot];
  const pitcherId =
    before.rosterPitchers?.[pitchingTeam]?.[before.activePitcherIdx?.[pitchingTeam] ?? 0] ?? null;
  const pitcherHand = pitcherId
    ? resolvePitcherHandedness(before.handednessByTeam?.[pitchingTeam]?.[pitcherId], pitcherId)
    : "R";
  const batterSide = resolveEffectiveBatterSide(
    lineupId
      ? resolvePlayerHandedness(before.handednessByTeam?.[battingTeam]?.[lineupId], lineupId)
      : "R",
    pitcherHand,
  );
  const { controlMod, staminaMod } =
    (pitcherId && before.resolvedMods?.[pitchingTeam]?.[pitcherId]) || ZERO_MODS;
  const bunt = action.type === "bunt_attempt";

  return {
    pitchKey,
    batterId: resolveBatterPlayerId(before, battingTeam, slot),
    pitcherId,
    batterSide,
    pitcherHand,
    pitchType,
    outcome,
    bunt,
    balls,
    strikes,
    location: locatePitch(createPitchStream(peekSeed() ?? 0, pitchKey), {
      outcome,
      pitchType,
      batterSide,
      pitcherHand,
      bunt,
      battedBallType,
      balls,
      strikes,
      controlMod,
      fatigueFactor: computeFatigueFactor(
        before.pitcherPitchCount?.[pitchingTeam] ?? 0,
        before.pitcherBattersFaced?.[pitchingTeam] ?? 0,
        staminaMod,
      ),
    }),
  };
};

/**
 * Adds the pitch just thrown to `after.atBatPitches`. Draws nothing from the game's own
 * random sequence and changes nothing else.
 */
export const recordPitch = (before: State, action: GameAction, after: State): State => {
  const outcome = pitchOutcome(before, action, after);
  if (!outcome) return after;
  // Every pitch either moves the count or ends the at-bat, so 0-0 always means a new one.
  const startsAtBat = before.balls === 0 && before.strikes === 0;
  const earlier = startsAtBat ? [] : (before.atBatPitches ?? []);
  return { ...after, atBatPitches: [...earlier, describePitch(before, action, outcome)] };
};
