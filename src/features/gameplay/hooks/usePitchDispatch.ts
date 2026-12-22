import * as React from "react";

import type { PitchingRole } from "@feat/gameplay/components/SubstitutionPanel";
import {
  makeAiPitchingDecision,
  makeAiStrategyDecision,
  makeAiTacticalDecision,
} from "@feat/gameplay/context/aiManager";
import { detectFieldingDecision } from "@feat/gameplay/context/fieldingDecision";
import { GameAction, LogAction, State, Strategy } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import {
  applyChoices,
  type ManagerChoices,
  throwPitch,
  useIsNewEngineGame,
} from "@feat/gameplay/context/newEngine";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import { detectDecision } from "@feat/gameplay/context/reducer";

export interface PitchHandlerOptions {
  dispatch: (action: GameAction) => void;
  currentState: State;
  managerMode: boolean;
  strategy: Strategy;
  managedTeam: 0 | 1;
  skipDecision: boolean;
  /** A pinch runner still has to be offered a steal, even while other decisions are skipped. */
  newRunner?: boolean;
  dispatchLog?: (action: LogAction) => void;
  allTeamPitcherRoles?: [Record<string, PitchingRole>, Record<string, PitchingRole>];
  /** Runtime manager/AI decision tuning values. Defaults to DEFAULT_MANAGER_DECISION_VALUES. */
  decisionValues?: ManagerDecisionValues;
}

/**
 * Builds the function that plays one pitch from `currentState`, AI managers included.
 * Plain code without React, so that a skipped league game (`runHeadlessGameSim`) is played
 * by the same rules as one on screen.
 */
export const createPitchHandler = ({
  dispatch,
  currentState,
  managerMode,
  strategy,
  managedTeam,
  skipDecision,
  newRunner = false,
  dispatchLog,
  allTeamPitcherRoles,
  decisionValues = DEFAULT_MANAGER_DECISION_VALUES,
}: PitchHandlerOptions): (() => void) => {
  const handlePitch = () => {
    if (currentState.gameOver) return;
    if (managerMode && currentState.pendingDecision) return;

    // Defensive shift: offered once per half-inning when the managed team is FIELDING.
    // Respects the defensiveShiftEnabled knob.
    if (
      managerMode &&
      !skipDecision &&
      currentState.atBat !== managedTeam &&
      decisionValues.defensiveShiftEnabled
    ) {
      if (
        !currentState.defensiveShiftOffered &&
        currentState.balls === 0 &&
        currentState.strikes === 0
      ) {
        dispatch({ type: "set_pending_decision", payload: { kind: "defensive_shift" } });
        return;
      }
    }

    // Intentional walk: the fielding team's call. The human is asked while their team
    // is in the field; an unmanaged fielding team decides for itself further down.
    const fieldingDecision = detectFieldingDecision(currentState as State, decisionValues);
    if (fieldingDecision && managerMode && !skipDecision && currentState.atBat !== managedTeam) {
      dispatch({ type: "set_pending_decision", payload: fieldingDecision });
      return;
    }

    // ── AI manager for unmanaged teams ────────────────────────────────────────
    // Determine which teams are NOT managed by the human (or both when no manager mode).
    const isBattingUnmanaged = !managerMode || currentState.atBat !== managedTeam;
    const isFieldingUnmanaged = !managerMode || 1 - currentState.atBat !== managedTeam;
    const aiFieldingAction =
      fieldingDecision && isFieldingUnmanaged
        ? makeAiTacticalDecision(currentState as State, fieldingDecision, decisionValues)
        : null;

    // No batting decision is worth asking about when the batter is about to be walked.
    if (
      managerMode &&
      (!skipDecision || newRunner) &&
      currentState.atBat === managedTeam &&
      aiFieldingAction?.kind !== "tactical"
    ) {
      if (currentState.suppressNextDecision) {
        // Clear the suppression flag but still allow this pitch to proceed.
        // Suppression only disables decision evaluation for a single pitch.
        dispatch({ type: "clear_suppress_decision" });
      } else {
        const decision = detectDecision(currentState as State, strategy, true, decisionValues);
        const aboutRunner = decision?.kind === "steal" || decision?.kind === "ibb_or_steal";
        if (decision && (!skipDecision || aboutRunner)) {
          dispatch({ type: "set_pending_decision", payload: decision });
          return;
        }
      }
    }

    // Context-aware strategy for the unmanaged batting team — only computed when
    // needed (isBattingUnmanaged) so there's no overhead for human-managed pitches.
    const aiStrategy = isBattingUnmanaged
      ? makeAiStrategyDecision(currentState as State, currentState.atBat as 0 | 1)
      : "balanced";

    // Pitching change (fielding team): evaluate at start of each at-bat (0-0 count).
    if (currentState.balls === 0 && currentState.strikes === 0) {
      const pitchingTeamIdx = (1 - currentState.atBat) as 0 | 1;
      if (isFieldingUnmanaged) {
        const roles = allTeamPitcherRoles?.[pitchingTeamIdx] ?? {};
        const aiDecision = makeAiPitchingDecision(
          currentState as State,
          pitchingTeamIdx,
          roles,
          decisionValues.aiPitchingChangeAggressiveness,
        );
        if (aiDecision.kind === "pitching_change") {
          dispatch({
            type: "make_substitution",
            payload: {
              teamIdx: aiDecision.teamIdx,
              kind: "pitcher",
              pitcherIdx: aiDecision.pitcherIdx,
              reason: aiDecision.reasonText,
            },
          });
          // Continue — the pitch is still processed after the substitution.
        }
      }
    }

    // Fielding-team AI: defensive shift (unmanaged fielding team).
    // Respects the defensiveShiftEnabled knob.
    if (
      isFieldingUnmanaged &&
      decisionValues.defensiveShiftEnabled &&
      !currentState.defensiveShiftOffered &&
      currentState.balls === 0 &&
      currentState.strikes === 0
    ) {
      const shiftDecision = makeAiTacticalDecision(
        currentState as State,
        { kind: "defensive_shift" },
        decisionValues,
      );
      if (shiftDecision.kind === "tactical") {
        dispatch({
          type: shiftDecision.actionType as GameAction["type"],
          payload: shiftDecision.payload,
        });
        // The reducer for the defensive shift action marks the shift as offered so
        // we don't re-offer it every 0-0 count; no need for a pending/skip pair here.
        dispatchLog?.({ type: "log", payload: `The manager: ${shiftDecision.reasonText}.` });
        // Fall through — the pitch is still processed in the same tick.
      }
    }

    // Fielding-team AI: intentional walk. It replaces the pitch.
    if (aiFieldingAction?.kind === "tactical") {
      dispatch({
        type: aiFieldingAction.actionType as GameAction["type"],
        payload: aiFieldingAction.payload,
      });
      dispatchLog?.({ type: "log", payload: `The manager: ${aiFieldingAction.reasonText}.` });
      return;
    }

    // Batting-team AI: tactical decisions (steal, bunt, count modifiers, pinch-hitter).
    if (isBattingUnmanaged) {
      if (currentState.suppressNextDecision) {
        // Mirror the human-manager path: clear the suppress flag so AI decisions
        // resume for the next batter (e.g. after an intentional walk).
        dispatch({ type: "clear_suppress_decision" });
        // Fall through to normal pitch after clearing the suppress flag.
      } else {
        // AI batting path: use aiStealThreshold as the steal gate so the AI
        // can steal more aggressively than the human offer threshold.
        const aiDecisionValues: ManagerDecisionValues = {
          ...decisionValues,
          stealMinOfferPct: decisionValues.aiStealThreshold,
        };
        const battingDecision = detectDecision(
          currentState as State,
          aiStrategy,
          true,
          aiDecisionValues,
        );
        if (battingDecision) {
          const aiAction = makeAiTacticalDecision(
            currentState as State,
            battingDecision,
            decisionValues,
          );
          if (aiAction.kind === "tactical") {
            dispatch({
              type: aiAction.actionType as GameAction["type"],
              payload: aiAction.payload,
            });
            // After AI makes a concrete pinch-hit substitution, lock pinchHitterStrategy to
            // prevent the decision from being re-offered during this at-bat.
            // Use "contact" to reflect the AI's late-game tactical intent.
            if (
              battingDecision.kind === "pinch_hitter" &&
              aiAction.actionType === "make_substitution"
            ) {
              dispatch({ type: "set_pinch_hitter_strategy", payload: "contact" });
            }
            // Only log discrete, visible actions. Transient one-pitch modifiers
            // (set_one_pitch_modifier, set_pinch_hitter_strategy) are re-applied on
            // every pitch at the same count and would spam the play-by-play log.
            const isDiscreteAction = [
              "steal_attempt",
              "bunt_attempt",
              "make_substitution",
              "set_defensive_shift",
            ].includes(aiAction.actionType);
            if (isDiscreteAction) {
              dispatchLog?.({
                type: "log",
                payload: `The manager: ${aiAction.reasonText}.`,
              });
            }
            // Decisions that replace the pitch (steal_attempt, bunt_attempt) should
            // return early so the regular pitch is not also dispatched in the same tick.
            const replacePitch = ["steal_attempt", "bunt_attempt"].includes(aiAction.actionType);
            if (replacePitch) return;
          } else {
            // AI decided not to act — skip the decision so it is not re-offered
            dispatch({ type: "skip_decision" });
          }
        }
      }
    }
    // ── End AI manager ────────────────────────────────────────────────────────

    // ── Pitch resolution pipeline ─────────────────────────────────────────────

    // For unmanaged batting teams, use the AI's context-aware strategy.
    // For the human-managed team, use the human's configured strategy.
    // This applies regardless of whether the opposing team has a human manager.
    const baseStrategy = isBattingUnmanaged ? aiStrategy : strategy;
    const effectiveStrategy = currentState.pinchHitterStrategy ?? baseStrategy;
    const onePitchMod = currentState.onePitchModifier;
    resolvePitch({
      currentState,
      effectiveStrategy,
      onePitchMod,
      dispatch,
    });
  };

  return handlePitch;
};

/**
 * Builds and returns the pitch handler callback.
 * Receives current game state as direct parameters for proper React data flow.
 */
export const usePitchDispatch = ({
  dispatch,
  currentState,
  managerMode,
  strategy,
  managedTeam,
  skipDecision,
  newRunner,
  dispatchLog,
  allTeamPitcherRoles,
  decisionValues = DEFAULT_MANAGER_DECISION_VALUES,
}: PitchHandlerOptions): (() => void) => {
  const isNewEngineGame = useIsNewEngineGame();
  const { gameInstanceId, gameOver, pendingDecision } = currentState;
  // The settings are a new object on every render; only their contents matter.
  const chosen = JSON.stringify({ managerMode, managedTeam, strategy, decisionValues });
  const choices = React.useMemo(() => JSON.parse(chosen) as ManagerChoices, [chosen]);
  // The new engine is told at once, so that a question to a manager who just left goes away.
  React.useEffect(() => {
    if (isNewEngineGame) dispatch(applyChoices(choices));
  }, [isNewEngineGame, gameInstanceId, choices, dispatch]);

  const playClassic = React.useMemo(
    () =>
      createPitchHandler({
        dispatch,
        currentState,
        managerMode,
        strategy,
        managedTeam,
        skipDecision,
        newRunner,
        dispatchLog,
        allTeamPitcherRoles,
        decisionValues,
      }),
    [
      dispatch,
      dispatchLog,
      currentState,
      managedTeam,
      managerMode,
      allTeamPitcherRoles,
      skipDecision,
      newRunner,
      strategy,
      decisionValues,
    ],
  );

  // Both managers and every player decide inside the new engine.
  const playNew = React.useCallback(() => {
    if (gameOver || (managerMode && pendingDecision)) return;
    dispatch(throwPitch(choices));
  }, [choices, dispatch, gameOver, managerMode, pendingDecision]);

  return isNewEngineGame ? playNew : playClassic;
};
