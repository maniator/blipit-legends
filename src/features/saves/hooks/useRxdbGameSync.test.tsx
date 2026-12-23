import * as React from "react";

import type { ContextValue, GameAction } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { NewEngineGameContext } from "@feat/gameplay/context/newEngine";
import { forgetLeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import * as saveStoreModule from "@feat/saves/storage/saveStore";
import {
  keepStartedGame,
  readStartedGame,
  type StartedGame,
} from "@feat/saves/storage/startedGame";
import { askToKeepGame } from "@shared/utils/keepGame";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { someNewGame } from "@test/helpers/newEngine";
import { makeContextValue } from "@test/testHelpers";

import { useRxdbGameSync } from "./useRxdbGameSync";

vi.mock("@feat/saves/storage/saveStore", () => ({
  SaveStore: {
    appendEvents: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock("@shared/utils/rng", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/utils/rng")>();
  return { ...actual, getRngState: vi.fn().mockReturnValue(42) };
});

const setup = { strategy: "power" as const, managerMode: true, managedTeam: 1 as const };

const makeRefs = (saveId: string | null = "save_1") => ({
  rxSaveIdRef: { current: saveId } as React.MutableRefObject<string | null>,
  actionBufferRef: { current: [] as GameAction[] } as React.MutableRefObject<GameAction[]>,
});

/** Renders useRxdbGameSync with a controllable context. */
const renderSync = (
  refs: ReturnType<typeof makeRefs>,
  ctxOverrides: Partial<ContextValue> = {},
  gameShown = true,
  managed: Parameters<typeof useRxdbGameSync>[2]["setup"] = setup,
) => {
  const ctx = makeContextValue(ctxOverrides);
  return renderHook(
    () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown, setup: managed }),
    {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    },
  );
};

describe("useRxdbGameSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("never lets a finished game start again, even one that could not be saved", () => {
    keepStartedGame({
      saveId: "save_1",
      gameInstanceId: "game_1",
      setup: { seed: "a", playerOverrides: {} } as StartedGame["setup"],
    });
    renderSync(makeRefs(null), { gameOver: true });
    expect(readStartedGame()).toBeNull();
  });

  it("drops a new-engine game's moves instead of adding them to a save", () => {
    const refs = makeRefs();
    const ctx = { current: makeContextValue({ pitchKey: 1, inning: 1 }) };
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx.current}>
            <NewEngineGameContext.Provider value={someNewGame}>
              {children}
            </NewEngineGameContext.Provider>
          </GameContext.Provider>
        ),
      },
    );
    refs.actionBufferRef.current.push({ type: "new_engine_pitch" });
    ctx.current = makeContextValue({ pitchKey: 2, inning: 1 });
    rerender();
    window.dispatchEvent(new Event("pagehide"));
    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
    expect(refs.actionBufferRef.current).toEqual([]);
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
  });

  it("doesn't add a new-engine game's last moves to the save that is loaded after it", () => {
    const refs = makeRefs(null);
    const now = { onNew: true, ctx: makeContextValue({ pitchKey: 1 }) };
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={now.ctx}>
            <NewEngineGameContext.Provider value={now.onNew ? someNewGame : null}>
              {children}
            </NewEngineGameContext.Provider>
          </GameContext.Provider>
        ),
      },
    );
    refs.actionBufferRef.current.push({ type: "skip_decision" });
    refs.rxSaveIdRef.current = "save_1";
    Object.assign(now, { onNew: false, ctx: makeContextValue({ pitchKey: 40 }) });
    rerender();
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
    expect(refs.actionBufferRef.current).toEqual([]);
  });

  it("does not flush on initial render", () => {
    const refs = makeRefs();
    renderSync(refs);
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
  });

  it("does not call updateProgress on initial render", () => {
    const refs = makeRefs();
    renderSync(refs);
    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("flushes game events to appendEvents when pitchKey advances", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0, inning: 1, atBat: 0, gameOver: false });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    refs.actionBufferRef.current.push({ type: "hit", payload: { hitType: "single" } });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1, inning: 1, atBat: 0, gameOver: false });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledWith("save_1", [
      { type: "hit", at: 0, payload: { hitType: "single" } },
    ]);
  });

  it("preserves the buffer when no saveId is set (createSave may still be resolving)", () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    refs.actionBufferRef.current.push({ type: "hit", payload: {} });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });

    // Buffer must NOT be drained — the actions will be flushed on the next
    // pitchKey advance once createSave resolves and sets the save ID.
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
    expect(refs.actionBufferRef.current).toHaveLength(1);
  });

  it("flushes buffered actions accumulated before saveId was set, on next pitchKey advance", () => {
    const refs = makeRefs(null); // saveId not set initially
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    // Actions arrive before createSave has resolved (saveId = null).
    refs.actionBufferRef.current.push({ type: "strike", payload: { swung: false } });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
    expect(refs.actionBufferRef.current).toHaveLength(1); // still buffered

    // createSave resolves — save ID now available.
    refs.rxSaveIdRef.current = "save_1";

    // Next pitch — buffer is now flushed with all accumulated actions.
    refs.actionBufferRef.current.push({ type: "hit", payload: { hitType: "single" } });
    act(() => {
      ctx = makeContextValue({ pitchKey: 2 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledWith("save_1", [
      { type: "strike", at: 1, payload: { swung: false } },
      { type: "hit", at: 1, payload: { hitType: "single" } },
    ]);
  });

  it("filters out non-game-event actions (reset, setTeams, restore_game)", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    refs.actionBufferRef.current.push(
      { type: "reset" },
      { type: "setTeams", payload: { teams: ["A", "B"] } },
      { type: "strike", payload: { swung: true } },
    );
    act(() => {
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledWith("save_1", [
      { type: "strike", at: 0, payload: { swung: true } },
    ]);
  });

  it("does not call appendEvents when only non-game actions were buffered", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    refs.actionBufferRef.current.push({ type: "reset" }, { type: "setTeams", payload: {} });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
  });

  it("calls updateProgress with stateSnapshot on half-inning transition", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({
      pitchKey: 5,
      inning: 1,
      atBat: 0,
      score: [2, 1] as [number, number],
    });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    act(() => {
      ctx = makeContextValue({
        pitchKey: 5,
        inning: 1,
        atBat: 1,
        score: [2, 1] as [number, number],
      });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "save_1",
      5,
      expect.objectContaining({
        scoreSnapshot: { away: 2, home: 1 },
        inningSnapshot: { inning: 1, atBat: 1 },
        stateSnapshot: expect.objectContaining({ rngState: 42 }),
      }),
      { unlessAhead: true },
    );
  });

  it("does not call updateProgress when halfKey does not change", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ inning: 2, atBat: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    act(() => {
      ctx = makeContextValue({ inning: 2, atBat: 0, strikes: 1 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("does not call updateProgress on half-inning when no saveId", () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ inning: 1, atBat: 0 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    act(() => {
      ctx = makeContextValue({ inning: 1, atBat: 1 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("calls updateProgress with stateSnapshot when game ends", async () => {
    const refs = makeRefs();
    let ctx = makeContextValue({
      pitchKey: 10,
      inning: 9,
      atBat: 1,
      score: [3, 2] as [number, number],
      gameOver: false,
    });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    await act(async () => {
      ctx = makeContextValue({
        pitchKey: 10,
        inning: 9,
        atBat: 1,
        score: [3, 2] as [number, number],
        gameOver: true,
      });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "save_1",
      10,
      expect.objectContaining({
        scoreSnapshot: { away: 3, home: 2 },
        stateSnapshot: expect.objectContaining({ rngState: 42 }),
      }),
      { unlessAhead: true },
    );
  });

  it("keeps trying to save the result on a full device", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { updateProgress } = saveStoreModule.SaveStore;
    vi.mocked(updateProgress).mockRejectedValueOnce(new DOMException("", "QuotaExceededError"));
    const { unmount } = renderSync(makeRefs(), { gameOver: true });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(updateProgress).toHaveBeenCalledTimes(2);
    unmount();
    vi.useRealTimers();
  });

  it("does not call updateProgress on game over when no saveId", async () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ gameOver: false });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    await act(async () => {
      ctx = makeContextValue({ gameOver: true });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("does not call updateProgress on game over when wasAlreadyFinalOnLoad is true", async () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ gameOver: false });
    const { rerender } = renderHook(
      () =>
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, {
          gameShown: true,
          setup,
          wasAlreadyFinalOnLoad: true,
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    await act(async () => {
      ctx = makeContextValue({ gameOver: true });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("calls updateProgress on game over when wasAlreadyFinalOnLoad changes from true to false mid-session", async () => {
    const refs = makeRefs();
    let ctx = makeContextValue({
      pitchKey: 10,
      inning: 9,
      atBat: 1,
      score: [3, 2] as [number, number],
      gameOver: false,
    });
    let wasAlreadyFinalOnLoad = true;
    const { rerender } = renderHook(
      () =>
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, {
          gameShown: true,
          setup,
          wasAlreadyFinalOnLoad,
        }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    // Simulate loading a new (non-final) save mid-session — flag becomes false.
    act(() => {
      wasAlreadyFinalOnLoad = false;
      rerender();
    });

    // Now the game ends — updateProgress should be called since flag is now false.
    await act(async () => {
      ctx = makeContextValue({
        pitchKey: 10,
        inning: 9,
        atBat: 1,
        score: [3, 2] as [number, number],
        gameOver: true,
      });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "save_1",
      10,
      expect.objectContaining({ scoreSnapshot: { away: 3, home: 2 } }),
      { unlessAhead: true },
    );
  });

  it("calls updateProgress with stateSnapshot on unmount (navigate-away from /game)", () => {
    const refs = makeRefs();
    const ctx = makeContextValue({
      pitchKey: 7,
      inning: 3,
      atBat: 0,
      score: [1, 2] as [number, number],
      gameOver: false,
    });
    const { unmount } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    vi.clearAllMocks();
    unmount();

    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "save_1",
      7,
      expect.objectContaining({
        scoreSnapshot: { away: 1, home: 2 },
        inningSnapshot: { inning: 3, atBat: 0 },
        stateSnapshot: expect.objectContaining({ rngState: 42 }),
      }),
      { unlessAhead: true },
    );
  });

  it("does not call updateProgress on unmount when saveId is not set", () => {
    const refs = makeRefs(null);
    const ctx = makeContextValue({ pitchKey: 5, inning: 2, atBat: 1 });
    const { unmount } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    vi.clearAllMocks();
    unmount();

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("does not call updateProgress for the half-inning when gameOver changes in the same render (prevents CONFLICT)", async () => {
    // Regression test: when the last half-inning and gameOver both flip in the
    // same render, the half-inning effect must NOT write — the game-over effect
    // is the sole writer so both effects don't race on the same document revision.
    const refs = makeRefs();
    let ctx = makeContextValue({ inning: 9, atBat: 1, gameOver: false, pitchKey: 20 });
    const { rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { gameShown: true, setup }),
      {
        wrapper: ({ children }: { children: React.ReactNode }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );

    vi.clearAllMocks();

    // Simulate game ending: halfKey advances (atBat 1→0 of next inning) AND
    // gameOver becomes true in the same render.
    await act(async () => {
      ctx = makeContextValue({ inning: 10, atBat: 0, gameOver: true, pitchKey: 21 });
      rerender();
    });

    // updateProgress should be called exactly once — from the game-over effect,
    // not twice (game-over + half-inning racing each other).
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledTimes(1);
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "save_1",
      21,
      expect.objectContaining({ scoreSnapshot: expect.any(Object) }),
      { unlessAhead: true },
    );
  });

  describe("when the page may be going away", () => {
    const { updateProgress } = saveStoreModule.SaveStore;
    const midInning = { pitchKey: 7, inning: 3, teams: ["ct_a", "ct_h"] as [string, string] };
    const hide = (state: DocumentVisibilityState) => {
      vi.spyOn(document, "visibilityState", "get").mockReturnValueOnce(state);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    beforeEach(() => forgetLeftGame());

    it.each([
      ["a reload", () => window.dispatchEvent(new Event("pagehide"))],
      ["a hidden tab", () => hide("hidden")],
    ])("keeps the exact pitch and how the game is managed (%s)", (_name, leave) => {
      renderSync(makeRefs(), midInning);
      leave();
      const managed = { ...setup, awayTeam: "ct_a", homeTeam: "ct_h" };
      expect(readLeftGame()).toMatchObject({
        id: "save_1",
        progressIdx: 7,
        setup: managed,
        stateSnapshot: { state: { pitchKey: 7, inning: 3 }, rngState: 42 },
      });
      expect(updateProgress).toHaveBeenCalledExactlyOnceWith(
        "save_1",
        7,
        expect.objectContaining({ setup: managed }),
        { unlessAhead: true },
      );
    });

    it("keeps nothing while the game is still opening, when the state is not the game's", () => {
      renderSync(makeRefs(), { pitchKey: 0 }, false);
      window.dispatchEvent(new Event("pagehide"));
      expect(readLeftGame()).toBeNull();
      expect(updateProgress).not.toHaveBeenCalled();
    });

    it("does nothing when the tab comes back", () => {
      renderSync(makeRefs(), midInning);
      hide("visible");
      expect(readLeftGame()).toBeNull();
      expect(updateProgress).not.toHaveBeenCalled();
    });

    it.each([
      ["has no save yet", makeRefs(null), {}],
      ["is over", makeRefs(), { gameOver: true }],
    ])("keeps no position of a game that %s", (_name, refs, state) => {
      renderSync(refs, { ...midInning, ...state });
      vi.clearAllMocks();
      window.dispatchEvent(new Event("pagehide"));
      expect(readLeftGame()).toBeNull();
      expect(updateProgress).not.toHaveBeenCalled();
    });

    it("says that a game without a save can't be kept, unless the league keeps it", async () => {
      const { unmount } = renderSync(makeRefs(null), midInning);
      expect(await askToKeepGame()).toBe(false);
      unmount();
      const league = { ...setup, seasonGameId: "g1" };
      const first = renderSync(makeRefs(null), midInning, true, league);
      expect(await askToKeepGame()).toBe(true);
      first.unmount();
      renderSync(makeRefs(), midInning);
      expect(await askToKeepGame()).toBe(true);
      expect(readLeftGame()).not.toBeNull();
    });

    it("takes the place of the game's start, unless it could not be kept", () => {
      keepStartedGame({
        saveId: "save_1",
        gameInstanceId: "game_1",
        setup: { seed: "a", playerOverrides: {} } as StartedGame["setup"],
      });
      renderSync(makeRefs(), midInning);
      const full = vi.spyOn(sessionStorage, "setItem").mockImplementationOnce(() => {
        throw new Error("full");
      });
      window.dispatchEvent(new Event("pagehide"));
      full.mockRestore();
      expect(readLeftGame()).toBeNull();
      expect(readStartedGame()).not.toBeNull();

      window.dispatchEvent(new Event("pagehide"));
      expect(readLeftGame()).not.toBeNull();
      expect(readStartedGame()).toBeNull();
    });
  });
});
