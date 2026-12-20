import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { useManagerSession } from "@feat/gameplay/hooks/useManagerSession";
import * as saveStoreModule from "@feat/saves/storage/saveStore";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import { type BufferedGameAction, useRxdbGameSync } from "./useRxdbGameSync";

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

const makeRefs = (saveId: string | null = "save_1") => ({
  rxSaveIdRef: { current: saveId } as React.MutableRefObject<string | null>,
  actionBufferRef: { current: [] as BufferedGameAction[] } as React.MutableRefObject<
    BufferedGameAction[]
  >,
});

/** Renders useRxdbGameSync with a controllable context. */
const renderSync = (
  refs: ReturnType<typeof makeRefs>,
  ctxOverrides: Partial<ContextValue> = {},
) => {
  const ctx = makeContextValue(ctxOverrides);
  return renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
    wrapper: ({ children }: { children: React.ReactNode }) => (
      <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
    ),
  });
};

describe("useRxdbGameSync", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records a new game paused before the first pitch and its first live command", async () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ pitchKey: 0 });
    const { result, rerender } = renderHook(
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef),
      {
        wrapper: ({ children }) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );
    await act(async () => result.current("new-game"));
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledWith(
      "new-game",
      0,
      expect.objectContaining({ stateSnapshot: expect.objectContaining({ rngState: 42 }) }),
    );
    await act(async () => {
      refs.actionBufferRef.current.push({ type: "strike", at: 0, payload: { swung: false } });
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenLastCalledWith(
      "new-game",
      1,
      expect.objectContaining({ stateSnapshot: expect.objectContaining({ rngState: 42 }) }),
    );
    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledTimes(1);
  });

  it("checkpoints the same command's play-by-play before React renders it", () => {
    const refs = makeRefs();
    const { result } = renderHook(
      () => {
        const game = useGameContext();
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef);
        return game;
      },
      {
        wrapper: ({ children }) => (
          <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
        ),
      },
    );
    act(() => {
      result.current.dispatch({ type: "strike", payload: { swung: true, pitchType: "slider" } });
      window.dispatchEvent(new Event("pagehide"));
    });
    const saved = vi.mocked(saveStoreModule.SaveStore.updateProgress).mock.calls[0][2]
      ?.stateSnapshot;
    expect(saved?.state.pitchKey).toBe(1);
    expect(saved?.playByPlay).toEqual(result.current.log);
    expect(saved?.playByPlay?.[0]).toContain("Slider");
    expect(saved?.state).not.toHaveProperty("playByPlay");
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

  it("checkpoints a changed hitter despite an earlier save of the same prompt", async () => {
    const refs = makeRefs();
    const candidates = [
      { id: "b1", name: "Lee", contactMod: 10, powerMod: 0 },
      { id: "b2", name: "Patel", contactMod: 0, powerMod: 10 },
    ];
    const pendingDecision = { kind: "pinch_hitter", teamIdx: 0, lineupIdx: 0, candidates };
    const { result, unmount } = renderHook(
      () => {
        const game = useGameContext();
        const { captureInput, selection } = useManagerSession(game, true);
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { captureInput });
        return { dispatch: game.dispatch, selection };
      },
      {
        wrapper: ({ children }: React.PropsWithChildren) => (
          <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
        ),
      },
    );
    await act(async () =>
      result.current.dispatch({ type: "set_pending_decision", payload: pendingDecision }),
    );
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledOnce();
    act(() => result.current.selection.selectCandidate(candidates[1]));
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledTimes(2);
    await act(async () => {
      window.dispatchEvent(new Event("pagehide"));
      document.dispatchEvent(new Event("freeze"));
    });
    unmount();
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledTimes(2);
    const snapshot = vi.mocked(saveStoreModule.SaveStore.updateProgress).mock.lastCall?.[2]
      ?.stateSnapshot;
    expect(snapshot).toMatchObject({
      managerInput: { kind: "pinch_hitter", benchPlayerId: "b2" },
      state: { pendingDecision, pitchKey: 0 },
      rngState: 42,
    });
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
  });

  it("checkpoints current manager choices together with the pending decision on navigation", () => {
    const refs = makeRefs();
    const ctx = makeContextValue({
      pitchKey: 5,
      pendingDecision: { kind: "defensive_shift" },
    });
    const managerControls = { managerMode: true, managedTeam: 1, strategy: "power" } as const;
    const { rerender, unmount } = renderHook(
      ({ enabled }) =>
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, {
          managerControls: enabled ? managerControls : undefined,
        }),
      {
        initialProps: { enabled: false },
        wrapper: ({ children }: React.PropsWithChildren) => (
          <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
        ),
      },
    );
    rerender({ enabled: true });
    expect(saveStoreModule.SaveStore.updateProgress).toHaveBeenCalledOnce();
    unmount();
    const summary = vi.mocked(saveStoreModule.SaveStore.updateProgress).mock.lastCall?.[2];
    expect(summary?.stateSnapshot).toMatchObject({
      state: { pitchKey: 5, pendingDecision: { kind: "defensive_shift" } },
      rngState: 42,
      managerControls,
    });
    expect(summary).not.toHaveProperty("setup");
  });

  it("flushes game events to appendEvents without transient presentation metadata", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0, inning: 1, atBat: 0, gameOver: false });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    refs.actionBufferRef.current.push({
      type: "hit",
      at: 0,
      payload: { hitType: "single" },
      presentation: { pitchType: "slider" },
    });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1, inning: 1, atBat: 0, gameOver: false });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledWith("save_1", [
      { type: "hit", at: 0, payload: { hitType: "single" } },
    ]);
  });

  it.each([0, 8])("drops previous manager actions when restoring at pitch %d", (pitchKey) => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });
    refs.actionBufferRef.current.push(
      { type: "set_pending_decision", at: 0, payload: { kind: "defensive_shift" } },
      { type: "skip_decision", at: 0 },
      { type: "restore_game", at: 0, payload: makeContextValue({ pitchKey }) },
    );
    refs.rxSaveIdRef.current = "loaded";
    ctx = makeContextValue({ pitchKey });
    rerender();
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();

    refs.actionBufferRef.current.push({ type: "foul", at: pitchKey });
    ctx = makeContextValue({ pitchKey: pitchKey + 1 });
    rerender();
    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledExactlyOnceWith("loaded", [
      { type: "foul", at: pitchKey, payload: {} },
    ]);
  });

  it("preserves the buffer when no saveId is set (createSave may still be resolving)", () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    refs.actionBufferRef.current.push({ type: "hit", at: 0, payload: {} });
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
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    // Actions arrive before createSave has resolved (saveId = null).
    refs.actionBufferRef.current.push({ type: "strike", at: 0, payload: { swung: false } });
    act(() => {
      ctx = makeContextValue({ pitchKey: 1 });
      rerender();
    });
    expect(saveStoreModule.SaveStore.appendEvents).not.toHaveBeenCalled();
    expect(refs.actionBufferRef.current).toHaveLength(1); // still buffered

    // createSave resolves — save ID now available.
    refs.rxSaveIdRef.current = "save_1";

    // Next pitch — buffer is now flushed with all accumulated actions.
    refs.actionBufferRef.current.push({ type: "hit", at: 1, payload: { hitType: "single" } });
    act(() => {
      ctx = makeContextValue({ pitchKey: 2 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.appendEvents).toHaveBeenCalledWith("save_1", [
      { type: "strike", at: 0, payload: { swung: false } },
      { type: "hit", at: 1, payload: { hitType: "single" } },
    ]);
  });

  it("filters out non-game-event actions (reset, setTeams, restore_game)", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ pitchKey: 0 });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    refs.actionBufferRef.current.push(
      { type: "reset", at: 0 },
      { type: "setTeams", at: 0, payload: { teams: ["A", "B"] } },
      { type: "strike", at: 0, payload: { swung: true } },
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
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    refs.actionBufferRef.current.push(
      { type: "reset", at: 0 },
      { type: "setTeams", at: 0, payload: {} },
    );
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
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    );
  });

  it("does not call updateProgress when halfKey does not change", () => {
    const refs = makeRefs();
    let ctx = makeContextValue({ inning: 2, atBat: 0 });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

    act(() => {
      ctx = makeContextValue({ inning: 2, atBat: 0, strikes: 1 });
      rerender();
    });

    expect(saveStoreModule.SaveStore.updateProgress).not.toHaveBeenCalled();
  });

  it("does not call updateProgress on half-inning when no saveId", () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ inning: 1, atBat: 0 });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    );
  });

  it("does not call updateProgress on game over when no saveId", async () => {
    const refs = makeRefs(null);
    let ctx = makeContextValue({ gameOver: false });
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
        useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { wasAlreadyFinalOnLoad: true }),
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
      () => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef, { wasAlreadyFinalOnLoad }),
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
    const { unmount } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    );
  });

  it("does not call updateProgress on unmount when saveId is not set", () => {
    const refs = makeRefs(null);
    const ctx = makeContextValue({ pitchKey: 5, inning: 2, atBat: 1 });
    const { unmount } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    const { rerender } = renderHook(() => useRxdbGameSync(refs.rxSaveIdRef, refs.actionBufferRef), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={ctx}>{children}</GameContext.Provider>
      ),
    });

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
    );
  });
});
