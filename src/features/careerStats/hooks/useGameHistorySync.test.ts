import * as React from "react";

import { Hit } from "@shared/constants/hitTypes";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeIdleKeeper, someNewGame } from "@test/helpers/newEngine";
import { makeContextValue } from "@test/testHelpers";

// Mocks must use inline vi.fn() — no top-level variables before vi.mock().
// Only commitCompletedGame is used by the hook; the full store API is not needed here.
vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: { commitCompletedGame: vi.fn() },
  NEW_ENGINE_HISTORY_VERSION: 2,
}));

vi.mock("@feat/leagues/utils/commitSeasonGameStats", () => ({ commitSeasonGameStats: vi.fn() }));

vi.mock("@feat/gameplay/context/index", () => ({ useGameContext: vi.fn() }));

vi.mock("@shared/utils/rng", () => ({
  getSeed: vi.fn().mockReturnValue(12345),
  getRngState: vi.fn().mockReturnValue(null),
}));

// Import the hook and mocked modules after vi.mock declarations.
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { useGameContext } from "@feat/gameplay/context/index";
import { NewEngineGameContext } from "@feat/gameplay/context/newEngine";
import { commitSeasonGameStats } from "@feat/leagues/utils/commitSeasonGameStats";
import { appLog } from "@shared/utils/logger";

import { useGameHistorySync } from "./useGameHistorySync";

/** Minimal subset of a committed stat row used for player-ID assertions in these tests.
 *  Only `playerId` is needed; batting-stat fields are not asserted here. */
type StatRowShape = { playerId: string };

/**
 * Generous timeout for the retry test: React schedules state updates asynchronously
 * across 4 render cycles (initial + 3 retries). 2 s is ample for the test environment.
 */
const RETRY_TEST_TIMEOUT_MS = 2000;

afterEach(() => {
  vi.restoreAllMocks();
});

/** Helper: returns a MutableRefObject wrapping `value`. */
const makeRef = <T>(value: T): React.MutableRefObject<T> => ({ current: value });

describe("useGameHistorySync", () => {
  describe("happy path — game over triggers exactly one commit", () => {
    beforeEach(() => {
      vi.mocked(GameHistoryStore.commitCompletedGame).mockResolvedValue(undefined);
    });

    it("stores a season game under the season's id, in turn with the season's other games", async () => {
      vi.mocked(commitSeasonGameStats).mockResolvedValue(undefined);
      vi.mocked(GameHistoryStore.commitCompletedGame).mockClear();
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));
      renderHook(() =>
        useGameHistorySync(makeRef(null), false, makeRef<string | undefined>("sg_1")),
      );
      await waitFor(() => expect(commitSeasonGameStats).toHaveBeenCalledOnce());
      expect(vi.mocked(commitSeasonGameStats).mock.calls[0][0]).toBe("sg_1");
      expect(GameHistoryStore.commitCompletedGame).not.toHaveBeenCalled();
    });

    it("does NOT commit when gameOver is false", () => {
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: false }));
      renderHook(() => useGameHistorySync(makeRef("save_1"), false));
      expect(GameHistoryStore.commitCompletedGame).not.toHaveBeenCalled();
    });

    it("counts another finished game that is opened while the first is being counted", async () => {
      vi.mocked(GameHistoryStore.commitCompletedGame).mockClear();
      let finish = () => {};
      vi.mocked(GameHistoryStore.commitCompletedGame).mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );
      const show = (gameInstanceId: string) =>
        vi
          .mocked(useGameContext)
          .mockReturnValue(makeContextValue({ gameOver: true, gameInstanceId }));
      show("game_1");
      const { result, rerender } = renderHook(() => useGameHistorySync(makeRef(null), false));
      show("game_2");
      rerender();
      await act(async () => finish());
      rerender();
      expect(vi.mocked(GameHistoryStore.commitCompletedGame).mock.calls.map(([id]) => id)).toEqual([
        "game_1",
        "game_2",
      ]);
      expect(result.current.isCommitting).toBe(false);
    });

    it("counts a game on the new engine between storing its result and settling it", async () => {
      vi.spyOn(appLog, "error").mockImplementation(() => {});
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, gameInstanceId: "game_1" }),
      );
      const order: string[] = [];
      vi.mocked(GameHistoryStore.commitCompletedGame).mockImplementationOnce(async () => {
        order.push("count");
      });
      const keeper = {
        ...makeIdleKeeper("game_1"),
        flush: async () => {
          order.push("store");
          return order.length > 1;
        },
        settle: async () => void order.push("settle"),
      };
      const saveId = makeRef<string | null>("game_1");
      renderHook(() => useGameHistorySync(saveId, false, undefined, () => keeper), {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(NewEngineGameContext.Provider, { value: someNewGame }, children),
      });
      // The first time it can't be stored, so it isn't counted either.
      await waitFor(() => expect(order).toEqual(["store", "store", "count", "settle"]));
      expect(vi.mocked(GameHistoryStore.commitCompletedGame).mock.lastCall?.[1]).toMatchObject({
        schemaVersion: 2,
        // Counted again later, it must be found to be the same run.
        rngState: null,
      });
    });

    it("settles a second game that goes on from a save of the same one", async () => {
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, gameInstanceId: "save_1", countsAs: "game_1" }),
      );
      const settle = vi.fn(async () => {});
      const keeper = { ...makeIdleKeeper("save_1"), settle };
      const saveId = makeRef<string | null>("save_1");
      renderHook(() => useGameHistorySync(saveId, false, undefined, () => keeper), {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(NewEngineGameContext.Provider, { value: someNewGame }, children),
      });
      await waitFor(() => expect(settle).toHaveBeenCalledOnce());
      const [id, meta] = vi.mocked(GameHistoryStore.commitCompletedGame).mock.lastCall!;
      expect([id, meta.committedBySaveId]).toEqual(["game_1", "save_1"]);
    });

    it("settles both when the second is opened while the first is still on screen", async () => {
      const show = (gameInstanceId: string) =>
        vi
          .mocked(useGameContext)
          .mockReturnValue(
            makeContextValue({ gameOver: true, gameInstanceId, countsAs: "game_1" }),
          );
      const settled: string[] = [];
      let id = "save_1";
      const keeper = () => ({ ...makeIdleKeeper(id), settle: async () => void settled.push(id) });
      const saveId = makeRef<string | null>(null);
      show(id);
      const { rerender } = renderHook(() => useGameHistorySync(saveId, false, undefined, keeper), {
        wrapper: ({ children }: { children: React.ReactNode }) =>
          React.createElement(NewEngineGameContext.Provider, { value: someNewGame }, children),
      });
      await waitFor(() => expect(settled).toEqual(["save_1"]));
      id = "save_2";
      show(id);
      rerender();
      await waitFor(() => expect(settled).toEqual(["save_1", "save_2"]));
    });

    it("counts a result once it can be stored again, however long that took", async () => {
      vi.spyOn(appLog, "error").mockImplementation(() => {});
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, gameInstanceId: "game_1" }),
      );
      const flush = vi.fn(async () => false);
      const keeper = { ...makeIdleKeeper("game_1"), flush };
      const saveId = makeRef<string | null>("game_1");
      const { rerender } = renderHook(
        ({ works }) => useGameHistorySync(saveId, false, undefined, () => keeper, works),
        {
          initialProps: { works: false },
          wrapper: ({ children }: { children: React.ReactNode }) =>
            React.createElement(NewEngineGameContext.Provider, { value: someNewGame }, children),
        },
      );
      await waitFor(() => expect(flush).toHaveBeenCalledTimes(4));
      expect(GameHistoryStore.commitCompletedGame).not.toHaveBeenCalled();
      flush.mockResolvedValue(true);
      rerender({ works: true });
      await waitFor(() => expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(1));
    });

    it("commits once when gameOver is true", async () => {
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));
      const { rerender } = renderHook(() => useGameHistorySync(makeRef("save_1"), false));
      await act(async () => {
        await Promise.resolve();
      });
      rerender();
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(1);
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledWith(
        "save_1",
        expect.objectContaining({ committedBySaveId: "save_1" }),
        expect.any(Array),
        expect.any(Array),
      );
    });

    it("uses gameInstanceId as the primary key when present in state", async () => {
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, gameInstanceId: "game_abc" }),
      );
      renderHook(() => useGameHistorySync(makeRef("save_1"), false));
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledWith(
        "game_abc",
        expect.objectContaining({ committedBySaveId: "save_1" }),
        expect.any(Array),
        expect.any(Array),
      );
    });

    it("does NOT commit a second time on re-render", async () => {
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));
      const ref = makeRef("save_1");
      const { rerender } = renderHook(() => useGameHistorySync(ref, false));
      await act(async () => {
        await Promise.resolve();
      });
      rerender();
      rerender();
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(1);
    });

    it("builds stat rows from play log entries", async () => {
      // Provide a play log so the stat-building loop runs (covering buildPlayerKey).
      const playLog = [
        {
          inning: 1,
          half: 0 as const,
          batterNum: 1,
          playerId: "p1",
          team: 0 as const,
          event: Hit.Single,
          runs: 0,
          rbi: 0,
        },
      ];
      const strikeoutLog = [{ team: 0 as const, batterNum: 2, playerId: "p2" }];
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, playLog, strikeoutLog }),
      );
      renderHook(() => useGameHistorySync(makeRef("save_1"), false));
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(1);
      // Stat rows should include the batter from team 0.
      const statRows = vi.mocked(GameHistoryStore.commitCompletedGame).mock
        .calls[0][2] as StatRowShape[];
      expect(statRows.some((r) => r.playerId === "p1")).toBe(true);
    });
  });

  describe("wasAlreadyFinalOnLoad guard", () => {
    it("does NOT commit when wasAlreadyFinalOnLoad is true", async () => {
      vi.mocked(GameHistoryStore.commitCompletedGame).mockResolvedValue(undefined);
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));
      renderHook(() => useGameHistorySync(makeRef("save_1"), true));
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).not.toHaveBeenCalled();
    });
  });

  describe("missing saveId guard", () => {
    it("does NOT commit when rxSaveIdRef.current is null AND state has no gameInstanceId", async () => {
      vi.mocked(GameHistoryStore.commitCompletedGame).mockResolvedValue(undefined);
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));
      renderHook(() => useGameHistorySync(makeRef(null), false));
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).not.toHaveBeenCalled();
    });

    it("DOES commit using gameInstanceId when rxSaveIdRef.current is null but state has gameInstanceId", async () => {
      // This covers the SPEED_INSTANT race: createSave() hasn't resolved yet (saveId is
      // still null) but the game has already ended.  The fix ensures we use
      // state.gameInstanceId as the primary key so career stats are never dropped.
      vi.mocked(GameHistoryStore.commitCompletedGame).mockResolvedValue(undefined);
      vi.mocked(useGameContext).mockReturnValue(
        makeContextValue({ gameOver: true, gameInstanceId: "game_instant_race" }),
      );
      renderHook(() => useGameHistorySync(makeRef(null), false));
      await act(async () => {
        await Promise.resolve();
      });
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(1);
      expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledWith(
        "game_instant_race",
        expect.objectContaining({ homeTeamId: expect.any(String) }),
        expect.any(Array),
        expect.any(Array),
      );
    });
  });

  describe("retry on transient failure", () => {
    it("retries exactly MAX_COMMIT_RETRIES (3) times after initial failure — 4 total calls", async () => {
      const logSpy = vi.spyOn(appLog, "error").mockImplementation(() => {});
      const error = Object.assign(new Error("DB error"), { code: "QUOTA_EXCEEDED" });
      vi.mocked(GameHistoryStore.commitCompletedGame).mockRejectedValue(error);
      vi.mocked(useGameContext).mockReturnValue(makeContextValue({ gameOver: true }));

      renderHook(() => useGameHistorySync(makeRef("save_1"), false));

      // waitFor polls until the assertion passes, making the test resilient to React's
      // async render scheduling across 4 render cycles (initial + 3 retries = 4 total).
      await waitFor(
        () => {
          expect(GameHistoryStore.commitCompletedGame).toHaveBeenCalledTimes(4);
        },
        { timeout: RETRY_TEST_TIMEOUT_MS },
      );
      expect(logSpy).toHaveBeenCalled();
    });
  });
});
