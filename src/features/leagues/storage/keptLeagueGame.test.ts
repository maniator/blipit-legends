import { type LeagueGame, loadLeagueGame } from "@feat/leagues/utils/leagueGame";
import { keepStartedGame, readStartedGame } from "@feat/saves/storage/startedGame";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveRecord } from "@storage/types";
import { makeState } from "@test/testHelpers";

import {
  continueLeagueGame,
  continueLeagueGameFromSave,
  keptLeagueGame,
  lastLeagueGameId,
} from "./keptLeagueGame";
import {
  markOtherGameStarted,
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/leagues/utils/leagueGame", () => ({ loadLeagueGame: vi.fn() }));

const leaveLeagueGame = () =>
  writeSeasonGameProgress({
    seed: "abc",
    setup: {
      strategy: "contact",
      managedTeam: 0,
      managerMode: false,
      homeTeam: "ct_h",
      awayTeam: "ct_a",
      seasonGameId: "sg_1",
    },
    stateSnapshot: { state: makeState({ inning: 4 }), rngState: 42 },
  });

describe("kept league game", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it("is the last game until another one starts", () => {
    expect(lastLeagueGameId()).toBeNull();
    leaveLeagueGame();
    expect(lastLeagueGameId()).toBe("sg_1");
    markOtherGameStarted();
    expect(lastLeagueGameId()).toBeNull();
  });

  it("becomes the last game again when it is continued, unchanged", () => {
    leaveLeagueGame();
    const left = readSeasonGameProgress("sg_1");
    markOtherGameStarted();
    keepStartedGame({
      saveId: "save_1",
      gameInstanceId: "gi_1",
      setup: { seed: "x", playerOverrides: {} } as Parameters<typeof keepStartedGame>[0]["setup"],
    });

    expect(continueLeagueGame("sg_1")).toBe(true);
    expect(lastLeagueGameId()).toBe("sg_1");
    expect(readSeasonGameProgress("sg_1")).toEqual(left);
    expect(readStartedGame()).toBeNull();
  });

  it("does not continue a league game that was not the one kept", () => {
    leaveLeagueGame();
    markOtherGameStarted();
    expect(continueLeagueGame("sg_2")).toBe(false);
    expect(lastLeagueGameId()).toBeNull();
  });

  it("says how each game was left", () => {
    leaveLeagueGame();
    expect(keptLeagueGame("sg_1")).toEqual({ inning: 4, choice: "manage" });
    expect(keptLeagueGame("sg_2")).toBeNull();
  });
});

describe("continuing a league game from a save", () => {
  const save = (setup: Partial<SaveRecord["setup"]>, state: Parameters<typeof makeState>[0]) =>
    ({
      id: "save_1",
      seed: "fromsave",
      setup: {
        strategy: "contact",
        managedTeam: 0,
        managerMode: true,
        homeTeam: "ct_h",
        awayTeam: "ct_a",
        ...setup,
      },
      stateSnapshot: { state: makeState(state), rngState: 7 },
    }) as SaveRecord;
  const leagueSave = save({}, { inning: 3, gameInstanceId: "sg_1" });
  const found = (game: Partial<LeagueGame>) =>
    vi.mocked(loadLeagueGame).mockResolvedValue(game as LeagueGame);

  beforeEach(() => {
    localStorage.clear();
    vi.mocked(loadLeagueGame).mockReset();
  });

  it("takes the league game back to the save", async () => {
    leaveLeagueGame();
    found({ status: "open", playersSide: 0 });
    expect(await continueLeagueGameFromSave(leagueSave)).toBe("sg_1");
    expect(lastLeagueGameId()).toBe("sg_1");
    expect(readSeasonGameProgress("sg_1")).toMatchObject({
      seed: "fromsave",
      setup: { managedTeam: 0, managerMode: true, seasonGameId: "sg_1" },
      stateSnapshot: { state: { inning: 3 }, rngState: 7 },
    });
  });

  it("keeps a game without the player's team watched, whatever an older save says", async () => {
    found({ status: "open", playersSide: null });
    await continueLeagueGameFromSave(leagueSave);
    expect(keptLeagueGame("sg_1")).toEqual({ inning: 3, choice: "watch" });
  });

  it.each(["finished", "season_over", "not_yet", "unknown"] as const)(
    "changes nothing when the game is %s",
    async (status) => {
      leaveLeagueGame();
      found({ status });
      expect(await continueLeagueGameFromSave(leagueSave)).toBeNull();
      expect(keptLeagueGame("sg_1")?.inning).toBe(4);
    },
  );

  it("leaves other saves and finished ones alone", async () => {
    expect(await continueLeagueGameFromSave(save({}, { gameInstanceId: "gi_1" }))).toBeNull();
    const final = save({}, { gameInstanceId: "sg_1", gameOver: true });
    expect(await continueLeagueGameFromSave(final)).toBeNull();
    expect(loadLeagueGame).not.toHaveBeenCalled();
  });
});
