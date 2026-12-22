import { keepStartedGame, readStartedGame } from "@feat/saves/storage/startedGame";
import { beforeEach, describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import { continueLeagueGame, lastLeagueGameId } from "./keptLeagueGame";
import {
  markOtherGameStarted,
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "./seasonGameProgress";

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
    const left = readSeasonGameProgress();
    markOtherGameStarted();
    keepStartedGame({
      saveId: "save_1",
      gameInstanceId: "gi_1",
      setup: { seed: "x", playerOverrides: {} } as Parameters<typeof keepStartedGame>[0]["setup"],
    });

    expect(continueLeagueGame("sg_1")).toBe(true);
    expect(lastLeagueGameId()).toBe("sg_1");
    expect(readSeasonGameProgress()).toEqual(left);
    expect(readStartedGame()).toBeNull();
  });

  it("does not continue a league game that was not the one kept", () => {
    leaveLeagueGame();
    markOtherGameStarted();
    expect(continueLeagueGame("sg_2")).toBe(false);
    expect(lastLeagueGameId()).toBeNull();
  });
});
