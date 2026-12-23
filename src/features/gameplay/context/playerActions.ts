import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";
import { pitchName, pitchStrikeZoneMod } from "@feat/gameplay/constants/pitchTypes";
import getRandomInt from "@feat/gameplay/utils/getRandomInt";
import { Hit } from "@shared/constants/hitTypes";

import type { OnePitchModifier } from "./decisionTypes";
import type { State } from "./gameStateTypes";
import { hitBall } from "./hitBall";
import { updateActivePitcherLog } from "./pitcherLog";
import { computeFatigueFactor } from "./pitchSimulation";
import { incrementPitchCount, playerOut } from "./playerOut";
import type { Strategy } from "./playerTypes";
import { ZERO_MODS } from "./resolvePlayerMods";
import { stratMod } from "./strategy";

export { buntAttempt } from "./buntAttempt";
export { stealAttempt } from "./stealAttempt";

export const playerStrike = (
  state: State,
  log: (msg: string) => void,
  swung = false,
  foul = false,
  pitchType?: OldPitchType,
): State => {
  // Count this pitch before processing its outcome.
  const stateWithPitch = incrementPitchCount(state);
  const newStrikes = stateWithPitch.strikes + 1;
  const pitchKey = (stateWithPitch.pitchKey ?? 0) + 1;
  const msg = (text: string) =>
    pitchType ? `${pitchName(pitchType)} — ${text}` : `${text[0].toUpperCase()}${text.slice(1)}`;

  if (newStrikes === 3) {
    log(
      swung
        ? msg("swing and a miss — strike three! He's out!")
        : msg("called strike three! He's out!"),
    );
    // Track strikeout for the active pitcher before recording the out.
    const pitchingTeam = (1 - (stateWithPitch.atBat as number)) as 0 | 1;
    const stateWithK = {
      ...stateWithPitch,
      pitcherGameLog: updateActivePitcherLog(
        stateWithPitch.pitcherGameLog ?? [[], []],
        pitchingTeam,
        (entry) => ({ ...entry, strikeoutsRecorded: entry.strikeoutsRecorded + 1 }),
      ),
    };
    return playerOut({ ...stateWithK, pitchKey }, log, true);
  }

  if (foul) {
    log(msg(`foul ball — strike ${newStrikes}.`));
  } else {
    log(
      swung ? msg(`swing and a miss — strike ${newStrikes}.`) : msg(`called strike ${newStrikes}.`),
    );
  }

  return {
    ...stateWithPitch,
    strikes: newStrikes,
    pendingDecision: null,
    onePitchModifier: null,
    hitType: undefined,
    pitchKey,
  };
};

export const playerBall = (
  state: State,
  log: (msg: string) => void,
  pitchType?: OldPitchType,
): State => {
  // Count this pitch before processing its outcome.
  const stateWithPitch = incrementPitchCount(state);
  const newBalls = stateWithPitch.balls + 1;
  const pitchKey = (stateWithPitch.pitchKey ?? 0) + 1;
  const msg = (text: string) =>
    pitchType ? `${pitchName(pitchType)} — ${text}` : `${text[0].toUpperCase()}${text.slice(1)}`;

  if (newBalls === 4) {
    log(msg("ball four — take your base!"));
    return hitBall(Hit.Walk, { ...stateWithPitch, pitchKey }, log);
  }

  log(msg(`ball ${newBalls}.`));
  return {
    ...stateWithPitch,
    balls: newBalls,
    pendingDecision: null,
    onePitchModifier: null,
    hitType: undefined,
    pitchKey,
  };
};

/** Called-strike chance (per 1000) for an average taken pitch with fewer than two strikes. */
const CALLED_STRIKE_BASE = 560;
/**
 * The same chance with two strikes. Batters swing at anything close then, so the pitches they
 * still take are mostly well off the plate. This keeps called third strikes near a quarter of
 * all strikeouts, as in the big leagues.
 */
const CALLED_THIRD_STRIKE_BASE = 220;

interface ComputeWaitOutcomeOptions {
  /** Strikes on the batter before this pitch. */
  strikes: number;
  strategy: Strategy;
  modifier: OnePitchModifier;
  pitchType?: OldPitchType;
  pitcherControlMod?: number;
  pitcherVelocityMod?: number;
  walkRateMultiplier?: number;
  calledStrikeRateMultiplier?: number;
}

const computeWaitOutcome = (
  random: number,
  {
    strikes,
    strategy,
    modifier,
    pitchType,
    pitcherControlMod = 0,
    pitcherVelocityMod = 0,
    walkRateMultiplier = 1,
    calledStrikeRateMultiplier = 1,
  }: ComputeWaitOutcomeOptions,
): "ball" | "strike" => {
  const zoneMod = pitchType ? pitchStrikeZoneMod(pitchType) : 1.0;
  // Higher control = pitcher more likely to throw strikes; higher velocity = harder to draw walks.
  // Clamp all thresholds to [0, 999] to stay within the getRandomInt(1000) RNG range.
  const controlFactor = 1 + (pitcherControlMod + pitcherVelocityMod / 2) / 100;
  if (modifier === "take") {
    const adjustedWalkChance = Math.min(
      999,
      Math.max(
        0,
        Math.round(
          (220 * stratMod(strategy, "walk") * walkRateMultiplier) / (zoneMod * controlFactor),
        ),
      ),
    );
    return random < adjustedWalkChance ? "ball" : "strike";
  }
  const calledStrikeBase = strikes >= 2 ? CALLED_THIRD_STRIKE_BASE : CALLED_STRIKE_BASE;
  const adjustedStrikeThreshold = Math.min(
    999,
    Math.max(
      0,
      Math.round(
        ((calledStrikeBase * zoneMod * controlFactor * calledStrikeRateMultiplier) /
          stratMod(strategy, "walk")) *
          (1 / Math.max(0.5, walkRateMultiplier)),
      ),
    ),
  );
  return random < adjustedStrikeThreshold ? "strike" : "ball";
};

interface PlayerWaitOptions {
  walkRateMultiplier?: number;
  calledStrikeRateMultiplier?: number;
}

export const playerWait = (
  state: State,
  log: (msg: string) => void,
  strategy: Strategy = "balanced",
  modifier: OnePitchModifier = null,
  pitchType?: OldPitchType,
  { walkRateMultiplier = 1, calledStrikeRateMultiplier = 1 }: PlayerWaitOptions = {},
): State => {
  const random = getRandomInt(1000);
  // Look up active pitcher's control and velocity mods
  const pitchingTeam = (1 - (state.atBat as number)) as 0 | 1;
  const activePitcherId =
    state.rosterPitchers[pitchingTeam]?.[state.activePitcherIdx[pitchingTeam]];
  const pitcherMods = activePitcherId
    ? (state.resolvedMods?.[pitchingTeam]?.[activePitcherId] ?? ZERO_MODS)
    : ZERO_MODS;
  const pitcherControlMod = pitcherMods.controlMod;
  const pitcherVelocityMod = pitcherMods.velocityMod;

  // Fatigue reduces effective control: a tired pitcher misses the zone more often.
  const pitcherBattersFaced = (state.pitcherBattersFaced ?? [0, 0])[pitchingTeam];
  const pitcherPitchCount = (state.pitcherPitchCount ?? [0, 0])[pitchingTeam];
  const fatigueFactor = computeFatigueFactor(
    pitcherPitchCount,
    pitcherBattersFaced,
    pitcherMods.staminaMod,
  );
  const fatigueControlPenalty = Math.round((fatigueFactor - 1) * 20);
  const effectiveControlMod = pitcherControlMod - fatigueControlPenalty;

  const outcome = computeWaitOutcome(random, {
    strikes: state.strikes,
    strategy,
    modifier,
    pitchType,
    pitcherControlMod: effectiveControlMod,
    pitcherVelocityMod,
    walkRateMultiplier,
    calledStrikeRateMultiplier,
  });
  return outcome === "ball"
    ? playerBall(state, log, pitchType)
    : playerStrike(state, log, false, false, pitchType);
};
