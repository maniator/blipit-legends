import type { DecisionType, OnePitchModifier } from "../decisionTypes";
import type { GameAction, State } from "../gameStateTypes";
import { createPitcherLogEntry, pushPitcherLogEntry } from "../pitcherLog";
import type { Strategy } from "../playerTypes";
import type { ReducerCtx } from "../reducerHelpers";
import { withDecisionLog } from "../reducerHelpers";
import { computeStealSuccessPct } from "../stealOdds";

const BASE_NAMES = ["1st", "2nd", "3rd"] as const;

/**
 * Resolves what happens to a waiting decision when a bench player enters the lineup.
 * Only a pinch-hitter decision for the replaced slot is answered by the substitution.
 * A pinch-hitter decision for another slot stays open without the player just used,
 * and every other decision is unaffected.
 */
const pendingDecisionAfterBatterSub = (
  pending: DecisionType | null,
  teamIdx: 0 | 1,
  lineupIdx: number,
  benchPlayerId: string,
): DecisionType | null => {
  if (pending?.kind !== "pinch_hitter" || pending.teamIdx !== teamIdx) return pending;
  if (pending.lineupIdx === lineupIdx) return null;
  return { ...pending, candidates: pending.candidates.filter((c) => c.id !== benchPlayerId) };
};

/**
 * A waiting steal belongs to the runner, so a pinch runner gets odds of their own. Without the
 * strategy that made the offer they cannot be worked out, and the offer lapses.
 */
const withRunnerStealOdds = (state: State, base: number, strategy?: Strategy): State => {
  const pending = state.pendingDecision;
  if (pending?.kind !== "steal" && pending?.kind !== "ibb_or_steal") return state;
  if (pending.base !== base) return state;
  if (!strategy) return { ...state, pendingDecision: null };
  const successPct = computeStealSuccessPct(pending.base, strategy, state);
  return { ...state, pendingDecision: { ...pending, successPct } };
};

/**
 * Handles manager/UI decision state actions.
 * Returns `undefined` for any action type that is not a decision action,
 * allowing the root reducer to fall through to its own branches.
 */
export const handleDecisionsAction = (
  state: State,
  action: GameAction,
  ctx: ReducerCtx,
): State | undefined => {
  const { log } = ctx;

  switch (action.type) {
    case "set_one_pitch_modifier": {
      const result = {
        ...state,
        onePitchModifier: action.payload as OnePitchModifier,
        pendingDecision: null,
      };
      return withDecisionLog(state, result, `${state.pitchKey}:${action.payload}`);
    }
    case "skip_decision": {
      const result = { ...state, pendingDecision: null };
      return withDecisionLog(state, result, `${state.pitchKey}:skip`);
    }
    case "set_pending_decision": {
      const newState: State = { ...state, pendingDecision: action.payload as DecisionType };
      if ((action.payload as DecisionType).kind === "defensive_shift") {
        newState.defensiveShiftOffered = true;
      }
      return newState;
    }
    case "clear_suppress_decision":
      return { ...state, suppressNextDecision: false };
    case "set_pinch_hitter_strategy": {
      const ph = action.payload as Strategy;
      const battingTeam = state.teamLabels[state.atBat as 0 | 1];
      log(`${battingTeam} manager: Pinch hitter in — playing ${ph} strategy.`);
      const result = { ...state, pinchHitterStrategy: ph, pendingDecision: null };
      return withDecisionLog(state, result, `${state.pitchKey}:pinch:${ph}`);
    }
    case "set_defensive_shift": {
      const shiftOn = action.payload as boolean;
      // Suppress re-announcement when the shift state hasn't actually changed.
      // Always set defensiveShiftOffered=true so the AI does not re-evaluate every at-bat.
      if (shiftOn === state.defensiveShift) {
        // True no-op: nothing to update at all.
        if (state.pendingDecision === null && state.defensiveShiftOffered) return state;
        const result = { ...state, pendingDecision: null, defensiveShiftOffered: true };
        // If this resolves a real pending decision, record it in decisionLog so
        // deterministic replay (useReplayDecisions) captures the manager's choice.
        if (state.pendingDecision !== null) {
          return withDecisionLog(
            state,
            result,
            `${state.pitchKey}:shift:${shiftOn ? "on" : "off"}`,
          );
        }
        return result;
      }
      const fieldingTeam = state.teamLabels[(1 - (state.atBat as number)) as 0 | 1];
      if (shiftOn)
        log(`${fieldingTeam} manager: Defensive shift on. The infield moves to the pull side.`);
      else log(`${fieldingTeam} manager: Normal alignment restored.`);
      const result = {
        ...state,
        defensiveShift: shiftOn,
        pendingDecision: null,
        defensiveShiftOffered: true,
      };
      return withDecisionLog(state, result, `${state.pitchKey}:shift:${shiftOn ? "on" : "off"}`);
    }
    case "make_substitution": {
      const p = action.payload as {
        teamIdx: 0 | 1;
        kind: "batter" | "pitcher";
        lineupIdx?: number;
        benchPlayerId?: string;
        pitcherIdx?: number;
        reason?: string;
        /** The managed team's strategy, for the steal odds of a pinch runner. */
        strategy?: Strategy;
        /** Set when the substitute is meant to run: nothing happens once this player is off base. */
        runnerId?: string;
      };
      const { teamIdx, kind } = p;
      const getPlayerName = (id: string): string =>
        state.playerOverrides[teamIdx][id]?.nickname ?? id.slice(0, 8);

      if (kind === "batter") {
        const { lineupIdx, benchPlayerId } = p;
        if (
          lineupIdx === undefined ||
          !benchPlayerId ||
          lineupIdx < 0 ||
          lineupIdx >= state.lineupOrder[teamIdx].length ||
          !state.rosterBench[teamIdx].includes(benchPlayerId)
        ) {
          return state;
        }
        const oldPlayerId = state.lineupOrder[teamIdx][lineupIdx];
        // No-reentry: refuse if bench player was already substituted out.
        if (state.substitutedOut[teamIdx].includes(benchPlayerId)) {
          return state;
        }
        // Whoever replaces a player on base takes over that base, as a pinch runner.
        const base =
          state.atBat === teamIdx ? (state.baseRunnerIds ?? []).indexOf(oldPlayerId) : -1;
        const runs = base >= 0 && Boolean(state.baseLayout[base]);
        if (p.runnerId && (!runs || p.runnerId !== oldPlayerId)) {
          return state;
        }
        const newLineup = [...state.lineupOrder[teamIdx]];
        newLineup[lineupIdx] = benchPlayerId;
        // Remove incoming player from bench; return old player to bench but mark as substituted out.
        const newBench = state.rosterBench[teamIdx].filter((id) => id !== benchPlayerId);
        newBench.push(oldPlayerId);
        const newLineupOrder: [string[], string[]] = [
          teamIdx === 0 ? newLineup : state.lineupOrder[0],
          teamIdx === 1 ? newLineup : state.lineupOrder[1],
        ];
        const newRosterBench: [string[], string[]] = [
          teamIdx === 0 ? newBench : state.rosterBench[0],
          teamIdx === 1 ? newBench : state.rosterBench[1],
        ];
        // Track the old player as substituted out (no-reentry).
        const newSubOut: [string[], string[]] = [
          teamIdx === 0 ? [...state.substitutedOut[0], oldPlayerId] : state.substitutedOut[0],
          teamIdx === 1 ? [...state.substitutedOut[1], oldPlayerId] : state.substitutedOut[1],
        ];
        const reasonSuffix = p.reason ? ` (${p.reason})` : "";
        const teamName = state.teamLabels[teamIdx];
        log(
          runs
            ? `${teamName}: ${getPlayerName(benchPlayerId)} in to run for ${getPlayerName(oldPlayerId)} at ${BASE_NAMES[base]}${reasonSuffix}.`
            : `${teamName}: ${getPlayerName(benchPlayerId)} in for ${getPlayerName(oldPlayerId)}${reasonSuffix}.`,
        );
        const substituted: State = {
          ...state,
          lineupOrder: newLineupOrder,
          rosterBench: newRosterBench,
          substitutedOut: newSubOut,
          pendingDecision: pendingDecisionAfterBatterSub(
            state.pendingDecision,
            teamIdx,
            lineupIdx,
            benchPlayerId,
          ),
        };
        if (!runs) return substituted;
        const baseRunnerIds = [...state.baseRunnerIds] as State["baseRunnerIds"];
        baseRunnerIds[base] = benchPlayerId;
        return withRunnerStealOdds({ ...substituted, baseRunnerIds }, base, p.strategy);
      }

      if (kind === "pitcher") {
        const { pitcherIdx } = p;
        if (
          pitcherIdx === undefined ||
          pitcherIdx < 0 ||
          pitcherIdx >= state.rosterPitchers[teamIdx].length ||
          pitcherIdx === state.activePitcherIdx[teamIdx]
        ) {
          return state;
        }
        const newPitcherId = state.rosterPitchers[teamIdx][pitcherIdx];
        // No-reentry: refuse if incoming pitcher was already substituted out.
        if (state.substitutedOut[teamIdx].includes(newPitcherId)) {
          return state;
        }
        const oldPitcherId = state.rosterPitchers[teamIdx][state.activePitcherIdx[teamIdx]];
        const newActivePitcherIdx: [number, number] = [
          teamIdx === 0 ? pitcherIdx : state.activePitcherIdx[0],
          teamIdx === 1 ? pitcherIdx : state.activePitcherIdx[1],
        ];
        // Track the old pitcher as substituted out (no-reentry).
        const newSubOut: [string[], string[]] = [
          teamIdx === 0 ? [...state.substitutedOut[0], oldPitcherId] : state.substitutedOut[0],
          teamIdx === 1 ? [...state.substitutedOut[1], oldPitcherId] : state.substitutedOut[1],
        ];
        // Reset batters-faced and pitch-count counters for the new pitcher.
        const newBattersFaced: [number, number] = [
          teamIdx === 0 ? 0 : state.pitcherBattersFaced[0],
          teamIdx === 1 ? 0 : state.pitcherBattersFaced[1],
        ];
        const newPitchCount: [number, number] = [
          teamIdx === 0 ? 0 : (state.pitcherPitchCount ?? [0, 0])[0],
          teamIdx === 1 ? 0 : (state.pitcherPitchCount ?? [0, 0])[1],
        ];
        const reasonSuffix = p.reason ? ` (${p.reason})` : "";
        const teamName = state.teamLabels[teamIdx];
        log(`${teamName} manager: ${getPlayerName(newPitcherId)} now pitching${reasonSuffix}.`);
        // Add a new pitcher log entry for the incoming pitcher.
        const newEntry = createPitcherLogEntry(teamIdx, newPitcherId, state);
        const newPitcherGameLog = pushPitcherLogEntry(
          state.pitcherGameLog ?? [[], []],
          teamIdx,
          newEntry,
        );
        return {
          ...state,
          activePitcherIdx: newActivePitcherIdx,
          substitutedOut: newSubOut,
          pitcherBattersFaced: newBattersFaced,
          pitcherPitchCount: newPitchCount,
          pitcherGameLog: newPitcherGameLog,
          // A reliever gets no credit for outs that errors cost before coming in, but
          // runners who were on after the inning should have ended stay unearned.
          unearnedRunnerIds:
            teamIdx !== state.atBat && state.outs + (state.missedOuts ?? 0) >= 3
              ? state.baseRunnerIds.filter((id): id is string => id !== null)
              : state.unearnedRunnerIds,
          missedOuts: teamIdx === state.atBat ? state.missedOuts : 0,
          missedOutRunnerIds: teamIdx === state.atBat ? state.missedOutRunnerIds : [],
        };
      }

      return state;
    }
    default:
      return undefined;
  }
};
