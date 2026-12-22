import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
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
  pitchType?: PitchType;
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
 * Adds the pitch just thrown, with its location, to `after.atBatPitches`.
 *
 * Everything about the matchup is read from `before`, because `after` may already show
 * the next batter or half-inning. Draws nothing from the game's own random sequence.
 */
export const recordPitch = (before: State, action: GameAction, after: State): State => {
  const outcome = pitchOutcome(before, action, after);
  if (!outcome) return after;

  const { pitchType = null, battedBallType = null } = (action.payload ?? {}) as PitchPayload;
  const { balls, strikes, atBat: battingTeam } = before;
  const pitchKey = before.pitchKey ?? 0;
  const pitchingTeam = (1 - battingTeam) as 0 | 1;
  const batterId = resolveBatterPlayerId(before, battingTeam, before.batterIndex[battingTeam]);
  const pitcherId =
    before.rosterPitchers?.[pitchingTeam]?.[before.activePitcherIdx?.[pitchingTeam] ?? 0] ?? null;
  const pitcherHand = pitcherId
    ? resolvePitcherHandedness(before.handednessByTeam?.[pitchingTeam]?.[pitcherId], pitcherId)
    : "R";
  const batterSide = resolveEffectiveBatterSide(
    resolvePlayerHandedness(before.handednessByTeam?.[battingTeam]?.[batterId], batterId),
    pitcherHand,
  );
  const { controlMod, staminaMod } =
    (pitcherId && before.resolvedMods?.[pitchingTeam]?.[pitcherId]) || ZERO_MODS;
  const bunt = action.type === "bunt_attempt";

  const record: PitchRecord = {
    pitchKey,
    batterId,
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

  // Every pitch either moves the count or ends the at-bat, so 0-0 always means a new one.
  const startsAtBat = balls === 0 && strikes === 0;
  const earlier = startsAtBat ? [] : (before.atBatPitches ?? []);
  return { ...after, atBatPitches: [...earlier, record] };
};
