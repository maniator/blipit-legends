import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { type ContextValue, GameContext } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { emptyBatterStat } from "@shared/utils/stats/computeBattingStatsFromLogs";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import type { PitcherGameStatRecord } from "@storage/types";

import { useCommentaryHistory } from "./useCommentaryHistory";

vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: { getCareerStats: vi.fn(), getPlayerCareerPitching: vi.fn() },
}));
const bat = vi.mocked(GameHistoryStore.getCareerStats);
const pitch = vi.mocked(GameHistoryStore.getPlayerCareerPitching);
let context: ContextValue;
const career = {
  ...emptyBatterStat(),
  gamesPlayed: 4,
  teamId: "east",
  atBats: 16,
  hits: 5,
  homers: 2,
  rbi: 8,
};

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <React.StrictMode>
    <GameContext.Provider value={context}>{children}</GameContext.Provider>
  </React.StrictMode>
);
const setup = (enabled = true) =>
  renderHook((on: boolean) => useCommentaryHistory(on), { wrapper, initialProps: enabled });

beforeEach(() => {
  context = {
    ...createFreshGameState(["east", "west"]),
    gameInstanceId: "active",
    lineupOrder: [["a"], ["b"]],
    rosterBench: [["c"], []],
    rosterPitchers: [[], ["p", "r"]],
    log: [],
    dispatch: vi.fn(),
    dispatchLog: vi.fn(),
  };
  bat.mockReset().mockResolvedValue({ a: career });
  pitch.mockReset().mockResolvedValue([]);
});

it("reads only prior completed games once and preloads the real bullpen without re-rendering a call", async () => {
  const row = {
    gameId: "old",
    playerId: "r",
    strikeoutsRecorded: 4,
    walksAllowed: 1,
    outsPitched: 9,
    earnedRuns: 1,
    saves: 1,
  } as PitcherGameStatRecord;
  pitch.mockImplementation(async (id) =>
    id === "r" ? [row, { ...row, gameId: "active" }, { ...row, playerId: "wrong" }] : [],
  );
  const { result, rerender } = setup();
  const read = result.current;
  expect(read()?.batting.size ?? 0).toBe(0);
  await waitFor(() => expect(read()?.pitching.get("r")?.strikeoutsRecorded).toBe(4));
  expect(bat).toHaveBeenCalledExactlyOnceWith(["a", "b", "c"], { excludeGameId: "active" });
  expect(read()?.batting.get("a")?.hits).toBe(5);
  expect(read()?.pitching.get("r")).toMatchObject({
    gamesPlayed: 1,
    outsPitched: 9,
    earnedRuns: 1,
    saves: 1,
  });
  expect(read()?.pitching.has("p")).toBe(false);
  context = { ...context, pitchKey: 7, lineupOrder: [["c"], ["b"]], rosterBench: [[], []] };
  rerender(true);
  await act(async () => {});
  expect(result.current).toBe(read);
  expect(bat).toHaveBeenCalledOnce();
  expect(pitch).toHaveBeenCalledTimes(2);
});

it("ignores a previous game's late result and isolates unavailable pitching history", async () => {
  const pending =
    Promise.withResolvers<Awaited<ReturnType<typeof GameHistoryStore.getCareerStats>>>();
  bat.mockReturnValueOnce(pending.promise).mockResolvedValueOnce({ a: { ...career, hits: 3 } });
  pitch.mockRejectedValue(new Error("storage unavailable"));
  const { result, rerender } = setup();
  await waitFor(() => expect(bat).toHaveBeenCalledOnce());
  context = { ...context, gameInstanceId: "next" };
  rerender(true);
  await waitFor(() => expect(result.current()?.batting.get("a")?.hits).toBe(3));
  await act(async () => pending.resolve({ a: career }));
  expect(result.current()?.gameId).toBe("next");
  expect(result.current()?.batting.get("a")?.hits).toBe(3);
  expect(result.current()?.pitching.size).toBe(0);
});

it("skips inactive, unidentified, legacy and completed games", async () => {
  const { result, rerender } = setup(false);
  await act(async () => {});
  context = { ...context, gameInstanceId: undefined };
  rerender(true);
  await act(async () => {});
  context = { ...context, gameInstanceId: "old", gameOver: true };
  rerender(true);
  await act(async () => {});
  context = {
    ...context,
    gameOver: false,
    lineupOrder: [[], []],
    rosterBench: [[], []],
    rosterPitchers: [[], []],
  };
  rerender(true);
  await act(async () => {});
  expect(result.current()?.batting.size ?? 0).toBe(0);
  expect(bat).not.toHaveBeenCalled();
  expect(pitch).not.toHaveBeenCalled();
});

it("requests only new stable IDs and suppresses ambiguous identities on both rosters", async () => {
  context = {
    ...context,
    lineupOrder: [
      ["a", "z"],
      ["b", "z"],
    ],
    rosterBench: [[], []],
  };
  const { result, rerender } = setup();
  await waitFor(() => expect(result.current()?.batting.get("a")?.hits).toBe(5));
  expect(bat.mock.calls[0][0]).toEqual(["a", "b"]);
  context = {
    ...context,
    lineupOrder: [
      ["x", "z"],
      ["b", "z"],
    ],
  };
  rerender(true);
  await waitFor(() => expect(bat).toHaveBeenCalledTimes(2));
  expect(bat).toHaveBeenLastCalledWith(["x"], { excludeGameId: "active" });
});
