import * as React from "react";

import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  GameProviderWrapper,
  useGameContext,
  useSimulationEvents,
} from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { play7thInningStretch, playVictoryFanfare } from "@feat/gameplay/utils/announce";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { StateSnapshot } from "@storage/types";

import { useGameAudio } from "./useGameAudio";
import { useManagerSession } from "./useManagerSession";
import { usePitchDispatch } from "./usePitchDispatch";

vi.mock("@feat/gameplay/utils/announce", () => ({
  playVictoryFanfare: vi.fn(),
  play7thInningStretch: vi.fn(),
}));

function mountGame() {
  const { result } = renderHook(
    () => {
      const game = useGameContext();
      const manager = useManagerSession(game, true);
      const pitch = usePitchDispatch({
        currentState: game,
        dispatch: game.dispatch,
        managerMode: true,
        managedTeam: 0,
        strategy: "balanced",
        skipDecision: manager.skipDecision,
        decisionValues: {
          ...DEFAULT_MANAGER_DECISION_VALUES,
          stealEnabled: false,
          defensiveShiftEnabled: true,
        },
      });
      useGameAudio(game.inning, game.atBat, game.gameOver, game.dispatchLog);
      return { game, pitch, ...manager, events: useSimulationEvents() };
    },
    {
      wrapper: ({ children }) => (
        <React.StrictMode>
          <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
        </React.StrictMode>
      ),
    },
  );
  const initial = createFreshGameState(["Away", "Home"]);
  const restore = (patch: Partial<State> = {}, managerInput?: StateSnapshot["managerInput"]) =>
    act(() => {
      const state = { ...initial, ...patch };
      result.current.restoreInput({ state, managerInput, rngState: null }, true);
      result.current.game.dispatch({ type: "restore_game", payload: state });
    });
  restore();
  return { result, restore };
}

describe("Restoring a game in place", () => {
  beforeEach(() => vi.clearAllMocks());

  it("discards later play-by-play entries and lets the loaded game add a fresh log", () => {
    const { result, restore } = mountGame();
    act(() => result.current.game.dispatch({ type: "foul" }));
    expect(result.current.game.log.length).toBeGreaterThan(0);
    restore();
    expect(result.current.game.log).toEqual([]);
    expect(result.current.events).toEqual([]);
    act(() => result.current.game.dispatchLog({ type: "log", payload: "Loaded" }));
    expect(result.current.game.log).toEqual(["Loaded"]);
  });

  it("clears both pending and answered decision suppression even at the same count", () => {
    const { result, restore } = mountGame();
    const ask = () =>
      act(() =>
        result.current.game.dispatch({
          type: "set_pending_decision",
          payload: { kind: "defensive_shift" },
        }),
      );
    ask();
    restore();
    expect(result.current.skipDecision).toBe(false);
    ask();
    act(() => result.current.game.dispatch({ type: "skip_decision" }));
    expect(result.current.skipDecision).toBe(true);
    restore();
    expect(result.current.skipDecision).toBe(false);
  });

  it("offers the walk before pitching to the next batter after a first-pitch pop-up", () => {
    const { result, restore } = mountGame();
    restore({ inning: 7, outs: 1, baseLayout: [0, 1, 0], batterIndex: [8, 0] });
    act(() => result.current.pitch());
    expect(result.current.game.pendingDecision?.kind).toBe("pinch_hitter");
    act(() => result.current.game.dispatch({ type: "skip_decision" }));
    expect(result.current.skipDecision).toBe(true);
    act(() => result.current.game.dispatch({ type: "hit", payload: { battedBallType: "pop_up" } }));
    expect(result.current.game).toMatchObject({
      balls: 0,
      strikes: 0,
      batterIndex: [0, 0],
      outs: 2,
    });
    act(() => result.current.pitch());
    expect(result.current.game).toMatchObject({ pendingDecision: { kind: "ibb" }, pitchKey: 1 });
  });

  it("restores an unconfirmed hitter by ID only while offered for this prompt", () => {
    const { result, restore } = mountGame();
    const candidates = [
      { id: "b1", name: "Lee", contactMod: 10, powerMod: 0 },
      { id: "b2", name: "Patel", contactMod: 0, powerMod: 10 },
    ];
    const pendingDecision = { kind: "pinch_hitter", teamIdx: 0, lineupIdx: 0, candidates } as const;
    restore({ pendingDecision });
    act(() => result.current.selection.selectCandidate(candidates[1]));
    const saved = result.current.captureInput(result.current.game);
    expect(saved).toEqual({ kind: "pinch_hitter", benchPlayerId: "b2" });
    const reloaded = structuredClone(pendingDecision);
    restore({ pendingDecision: reloaded }, saved);
    expect(result.current.selection.candidate).toBe(reloaded.candidates[1]);
    expect(result.current.game.pendingDecision).toEqual(pendingDecision);
    expect(result.current.skipDecision).toBe(false);
    restore({ pendingDecision: { ...pendingDecision, candidates: candidates.slice(0, 1) } }, saved);
    expect(result.current.selection.candidate).toBeUndefined();
    restore({ pendingDecision });
    expect(result.current.selection.candidate).toBeUndefined();
  });

  it("restores a skipped pinch decision without re-asking or suppressing the next batter", () => {
    const { result, restore } = mountGame();
    const start: Partial<State> = { inning: 7, outs: 1, baseLayout: [0, 1, 0] };
    restore(start);
    act(() => result.current.pitch());
    expect(result.current.game.pendingDecision?.kind).toBe("pinch_hitter");
    act(() => result.current.game.dispatch({ type: "skip_decision" }));
    const { game, captureInput } = result.current;
    const saved = captureInput(game);
    expect(saved).toEqual({ kind: "answered" });
    expect(captureInput({ ...game, gameInstanceId: "other" })).toBeUndefined();
    expect(captureInput({ ...game, batterIndex: [1, 0] })).toBeUndefined();
    restore(start, saved);
    expect(result.current.skipDecision).toBe(true);
    act(() => result.current.game.dispatch({ type: "hit", payload: { battedBallType: "pop_up" } }));
    expect(result.current.skipDecision).toBe(false);
    act(() => result.current.pitch());
    expect(result.current.game.pendingDecision?.kind).toBe("ibb");
    restore({ ...start, pendingDecision: { kind: "bunt" } }, saved);
    expect(result.current.skipDecision).toBe(false);
    restore(start);
    expect(result.current.skipDecision).toBe(false);
  });

  it("clears the intentional walk suppression on the next pitch, even from 0–0", () => {
    const { result, restore } = mountGame();
    restore({ inning: 7, outs: 2, baseLayout: [0, 1, 0] });
    act(() => result.current.pitch());
    expect(result.current.game.pendingDecision?.kind).toBe("ibb");
    act(() => result.current.game.dispatch({ type: "intentional_walk" }));
    expect(result.current.game).toMatchObject({ balls: 0, strikes: 0, suppressNextDecision: true });
    act(() => result.current.pitch());
    expect(result.current.game).toMatchObject({ pitchKey: 2, suppressNextDecision: false });
  });

  it("offers the shift after changing sides with both lineups at the same slot", () => {
    const { result, restore } = mountGame();
    restore({ inning: 7, outs: 2, baseLayout: [0, 1, 0] });
    act(() => result.current.pitch());
    expect(result.current.game.pendingDecision?.kind).toBe("ibb");
    act(() => result.current.game.dispatch({ type: "skip_decision" }));
    act(() => result.current.game.dispatch({ type: "hit", payload: { battedBallType: "pop_up" } }));
    expect(result.current.game).toMatchObject({ balls: 0, strikes: 0, atBat: 1 });
    act(() => result.current.pitch());
    expect(result.current.game).toMatchObject({
      pendingDecision: { kind: "defensive_shift" },
      pitchKey: 1,
    });
  });

  it("does not invent seventh-inning stretch calls or a final fanfare on load", () => {
    const { result, restore } = mountGame();
    restore({ inning: 7, atBat: 1 });
    expect(result.current.game.log).toEqual([]);
    expect(play7thInningStretch).not.toHaveBeenCalled();
    restore({ inning: 9, atBat: 1, gameOver: true, score: [0, 1], inningRuns: [[0], [1]] });
    expect(playVictoryFanfare).not.toHaveBeenCalled();
  });
});
