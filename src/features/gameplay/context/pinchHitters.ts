import type { DecisionType } from "./decisionTypes";
import type { State } from "./gameStateTypes";
import {
  buildHandednessMatchup,
  getHandednessOutcomeModifiers,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "./handednessMatchup";
import { computeBatterFatigueFactor } from "./pitchSimulation";
import { PINCH_HITTER_CONTACT_WEIGHT, PINCH_HITTER_POWER_WEIGHT } from "./playerTypes";

/** What a manager is shown when asked about a pinch hitter: the batter, and the bench, best first. */
export const describePinchHitters = (
  state: State,
): Extract<DecisionType, { kind: "pinch_hitter" }> => {
  const teamIdx = state.atBat as 0 | 1;
  const lineupIdx = (state.batterIndex ?? [0, 0])[teamIdx];
  const subOut = (state.substitutedOut ?? [[], []])[teamIdx];
  const teamMods = state.resolvedMods?.[teamIdx] ?? {};

  const pitchingTeam = (1 - (state.atBat as number)) as 0 | 1;
  const activePitcherId =
    state.rosterPitchers?.[pitchingTeam]?.[(state.activePitcherIdx ?? [0, 0])[pitchingTeam]];
  const pitcherHandedness = activePitcherId
    ? resolvePitcherHandedness(
        state.handednessByTeam[pitchingTeam]?.[activePitcherId],
        activePitcherId,
      )
    : "R";

  const currentBatterId = state.lineupOrder[teamIdx]?.[lineupIdx];
  const plateAppearancesByTeam = (state.batterPlateAppearances ?? [{}, {}])[teamIdx] ?? {};
  const currentBatterPa = currentBatterId ? (plateAppearancesByTeam[currentBatterId] ?? 0) : 0;
  const currentBatterStaminaMod = currentBatterId
    ? (teamMods[currentBatterId]?.staminaMod ?? 0)
    : 0;
  const currentBatterFatigue = computeBatterFatigueFactor(currentBatterPa, currentBatterStaminaMod);
  const currentBatterMatchupDeltaPct = currentBatterId
    ? getHandednessOutcomeModifiers(
        buildHandednessMatchup(
          resolvePlayerHandedness(
            state.handednessByTeam[teamIdx]?.[currentBatterId],
            currentBatterId,
          ),
          pitcherHandedness,
        ),
      ).promptDeltaPct
    : 0;

  const candidates = (state.rosterBench[teamIdx] ?? [])
    .filter((id) => !subOut.includes(id))
    .map((id) => {
      const batterHandedness = resolvePlayerHandedness(state.handednessByTeam[teamIdx]?.[id], id);
      const matchupDeltaPct = getHandednessOutcomeModifiers(
        buildHandednessMatchup(batterHandedness, pitcherHandedness),
      ).promptDeltaPct;
      const plateAppearances = plateAppearancesByTeam[id] ?? 0;
      const staminaMod = teamMods[id]?.staminaMod ?? 0;
      const fatigue = computeBatterFatigueFactor(plateAppearances, staminaMod);
      const effectiveContactMod = (teamMods[id]?.contactMod ?? 0) - fatigue.contactPenalty;
      const effectivePowerMod = (teamMods[id]?.powerMod ?? 0) - fatigue.powerPenalty;
      return {
        id,
        name: state.playerOverrides[teamIdx]?.[id]?.nickname ?? id.slice(0, 8),
        position: state.playerOverrides[teamIdx]?.[id]?.position,
        handedness: batterHandedness,
        contactMod: teamMods[id]?.contactMod ?? 0,
        powerMod: teamMods[id]?.powerMod ?? 0,
        plateAppearances,
        fatigueContactPenalty: fatigue.contactPenalty,
        fatiguePowerPenalty: fatigue.powerPenalty,
        effectiveContactMod,
        effectivePowerMod,
        matchupDeltaPct,
      };
    })
    .sort(
      (a, b) =>
        (b.effectiveContactMod ?? b.contactMod) * PINCH_HITTER_CONTACT_WEIGHT +
        (b.effectivePowerMod ?? b.powerMod) * PINCH_HITTER_POWER_WEIGHT +
        (b.matchupDeltaPct ?? 0) -
        ((a.effectiveContactMod ?? a.contactMod) * PINCH_HITTER_CONTACT_WEIGHT +
          (a.effectivePowerMod ?? a.powerMod) * PINCH_HITTER_POWER_WEIGHT +
          (a.matchupDeltaPct ?? 0)),
    );
  return {
    kind: "pinch_hitter",
    candidates,
    teamIdx,
    lineupIdx,
    pitcherHandedness,
    currentBatterMatchupDeltaPct,
    currentBatterPlateAppearances: currentBatterPa,
    currentBatterFatigueContactPenalty: currentBatterFatigue.contactPenalty,
    currentBatterFatiguePowerPenalty: currentBatterFatigue.powerPenalty,
  };
};
