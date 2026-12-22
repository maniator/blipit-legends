import * as React from "react";

import { GameContext } from "@feat/gameplay/context/index";
import {
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue, makeState } from "@test/testHelpers";

import { useSeasonGameSync } from "./useSeasonGameSync";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/leagues/utils/applySeasonGameResult", () => ({ applySeasonGameResult: vi.fn() }));

const finishGame = () =>
  act(async () => {
    renderHook(() => useSeasonGameSync({ current: "sg_1" }), {
      wrapper: ({ children }: { children: React.ReactNode }) => (
        <GameContext.Provider value={makeContextValue({ gameOver: true, score: [2, 5] })}>
          {children}
        </GameContext.Provider>
      ),
    });
  });

describe("useSeasonGameSync", () => {
  beforeEach(() => {
    localStorage.clear();
    writeSeasonGameProgress({
      seed: "s",
      setup: {
        strategy: "balanced",
        managedTeam: null,
        managerMode: false,
        homeTeam: "h",
        awayTeam: "a",
        seasonGameId: "sg_1",
      },
      stateSnapshot: { state: makeState(), rngState: 1 },
    });
  });

  it("drops the kept game once its result is stored", async () => {
    vi.mocked(applySeasonGameResult).mockResolvedValue(true);
    await finishGame();
    expect(applySeasonGameResult).toHaveBeenCalledWith(
      {},
      "sg_1",
      expect.objectContaining({ awayScore: 2, homeScore: 5 }),
    );
    expect(readSeasonGameProgress("sg_1")).toBeNull();
  });

  it("keeps the game when its result cannot be stored", async () => {
    vi.mocked(applySeasonGameResult).mockRejectedValue(new Error("db down"));
    await finishGame();
    expect(readSeasonGameProgress("sg_1")).not.toBeNull();
  });
});
