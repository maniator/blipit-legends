import * as React from "react";

import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  GameProviderWrapper,
  useGameContext,
  useSimulationEvents,
} from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { play7thInningStretch, playVictoryFanfare } from "@feat/gameplay/utils/announce";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useGameAudio } from "./useGameAudio";
import { useGameRefs } from "./useGameRefs";

vi.mock("@feat/gameplay/utils/announce", () => ({
  playVictoryFanfare: vi.fn(),
  play7thInningStretch: vi.fn(),
}));

function mountGame() {
  const { result } = renderHook(
    () => {
      const game = useGameContext();
      const { skipDecision } = useGameRefs(game);
      useGameAudio(game.inning, game.atBat, game.gameOver, game.dispatchLog);
      return { game, skipDecision, events: useSimulationEvents() };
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
  const restore = (patch: Partial<State> = {}) =>
    act(() =>
      result.current.game.dispatch({ type: "restore_game", payload: { ...initial, ...patch } }),
    );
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

  it("does not invent seventh-inning stretch calls or a final fanfare on load", () => {
    const { result, restore } = mountGame();
    restore({ inning: 7, atBat: 1 });
    expect(result.current.game.log).toEqual([]);
    expect(play7thInningStretch).not.toHaveBeenCalled();
    restore({ inning: 9, atBat: 1, gameOver: true, score: [0, 1], inningRuns: [[0], [1]] });
    expect(playVictoryFanfare).not.toHaveBeenCalled();
  });
});
