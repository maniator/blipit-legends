import * as React from "react";

import { type GameAction, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { useRxdbGameSync } from "./useRxdbGameSync";

vi.mock("@feat/saves/storage/saveStore", () => ({
  SaveStore: {
    appendEvents: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
  },
}));

const write = vi.mocked(SaveStore.updateProgress);
const controls = { managerMode: true, managedTeam: 1, strategy: "power" } as const;

function game(saveId: string | null = "visitors", final = false) {
  const slot = { current: saveId };
  const buffer = { current: [] as GameAction[] };
  const hook = renderHook(
    () => {
      useRxdbGameSync(slot, buffer, { wasAlreadyFinalOnLoad: final, managerControls: controls });
      return useGameContext().dispatch;
    },
    {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
      ),
    },
  );
  return { ...hook, slot, dispatch: hook.result.current };
}

beforeEach(() => {
  vi.clearAllMocks();
  write.mockResolvedValue(undefined);
  vi.mocked(SaveStore.appendEvents).mockResolvedValue(undefined);
  restoreRng(123);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("saves the latest command before React publishes it and ignores duplicate lifecycle events", async () => {
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  const { dispatch, unmount } = game();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(write).not.toHaveBeenCalled();
  act(() => {
    dispatch({ type: "strike" });
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(write).toHaveBeenCalledOnce();
  });
  await act(async () => {
    document.dispatchEvent(new Event("freeze"));
    window.dispatchEvent(new Event("pagehide"));
  });
  expect(write).toHaveBeenCalledExactlyOnceWith("visitors", 1, {
    scoreSnapshot: { away: 0, home: 0 },
    inningSnapshot: { inning: 1, atBat: 0 },
    stateSnapshot: {
      state: expect.objectContaining({ strikes: 1, pitchKey: 1 }),
      rngState: getRngState(),
      managerControls: controls,
    },
  });
  unmount();
  restoreRng(456);
  document.dispatchEvent(new Event("visibilitychange"));
  document.dispatchEvent(new Event("freeze"));
  window.dispatchEvent(new Event("pagehide"));
  expect(write).toHaveBeenCalledOnce();
});

it("records later hidden pitches and a manager prompt even without a new pitch", async () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const { dispatch } = game();
  await act(async () => dispatch({ type: "strike" }));
  await act(async () => dispatch({ type: "strike" }));
  await act(async () =>
    dispatch({ type: "set_pending_decision", payload: { kind: "defensive_shift" } }),
  );
  expect(write.mock.calls.map(([, pitch]) => pitch)).toEqual([1, 2, 2]);
  expect(write.mock.lastCall?.[2]?.stateSnapshot?.state.pendingDecision).toEqual({
    kind: "defensive_shift",
  });
  await act(async () => dispatch({ type: "skip_decision" }));
  expect(write.mock.lastCall?.[2]?.stateSnapshot?.state.pendingDecision).toBeNull();
});

it("serializes writes and coalesces rapid updates while preserving each slot and PRNG position", async () => {
  const waiting = Promise.withResolvers<void>();
  write.mockReturnValueOnce(waiting.promise);
  const { slot, dispatch } = game();
  window.dispatchEvent(new Event("pagehide"));
  act(() => dispatch({ type: "strike" }));
  document.dispatchEvent(new Event("freeze"));
  act(() => dispatch({ type: "strike" }));
  restoreRng(321);
  window.dispatchEvent(new Event("pagehide"));
  expect(write).toHaveBeenCalledOnce();
  slot.current = "locals";
  act(() => dispatch({ type: "restore_game", payload: makeState({ pitchKey: 7 }) }));
  restoreRng(987);
  document.dispatchEvent(new Event("freeze"));
  await act(async () => waiting.resolve());
  expect(
    write.mock.calls.map(([id, pitch, summary]) => [id, pitch, summary?.stateSnapshot?.rngState]),
  ).toEqual([
    ["visitors", 0, 123],
    ["locals", 7, 987],
    ["visitors", 2, 321],
  ]);
});

it("never writes an unowned or already final game when hiding, freezing or tearing down", () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  for (const session of [game(null), game("final", true)]) {
    document.dispatchEvent(new Event("visibilitychange"));
    document.dispatchEvent(new Event("freeze"));
    window.dispatchEvent(new Event("pagehide"));
    session.unmount();
  }
  expect(write).not.toHaveBeenCalled();
});

it("allows a new lifecycle event to retry a failed write of the same position", async () => {
  const log = vi.spyOn(appLog, "error").mockImplementation(() => {});
  const error = new Error("Storage interrupted");
  write.mockRejectedValueOnce(error);
  game();
  await act(async () => {
    document.dispatchEvent(new Event("freeze"));
  });
  expect(log).toHaveBeenCalledWith(expect.stringContaining("progress"), error);
  window.dispatchEvent(new Event("pagehide"));
  expect(write).toHaveBeenCalledTimes(2);
  expect(write.mock.calls[1]).toEqual(write.mock.calls[0]);
});

it("does not write old controls into a different game before its restore commits", () => {
  const { dispatch, slot } = game();
  act(() => {
    dispatch({ type: "restore_game", payload: makeState({ gameInstanceId: "new", pitchKey: 4 }) });
    slot.current = "new";
    window.dispatchEvent(new Event("pagehide"));
    expect(write).not.toHaveBeenCalled();
  });
  document.dispatchEvent(new Event("freeze"));
  expect(write).toHaveBeenCalledExactlyOnceWith("new", 4, expect.any(Object));
});
