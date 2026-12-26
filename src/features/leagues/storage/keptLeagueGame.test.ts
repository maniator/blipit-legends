import { countFinishedLeagueGames } from "@feat/leagues/utils/finishNewEngineGame";
import { type LeagueGame, loadLeagueGame } from "@feat/leagues/utils/leagueGame";
import { keepLeftGame, type LeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { keepStartedGame, readStartedGame } from "@feat/saves/storage/startedGame";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@feat/leagues/utils/finishNewEngineGame", () => ({ countFinishedLeagueGames: vi.fn() }));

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
    stateSnapshot: { state: makeState({ inning: 4, score: [2, 1] }), rngState: 42 },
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

  it("gives way to another game that this tab was playing, until it is continued", () => {
    leaveLeagueGame();
    keepLeftGame({
      id: "save_1",
      seed: "a",
      progressIdx: 5,
      setup: {},
      stateSnapshot: { state: makeState(), rngState: 1 },
    } as LeftGame);
    expect(lastLeagueGameId()).toBeNull();
    expect(continueLeagueGame("sg_1", 0)).toBe(true);
    expect(readLeftGame()).toBeNull();
    expect(lastLeagueGameId()).toBe("sg_1");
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

    expect(continueLeagueGame("sg_1", 0)).toBe(true);
    expect(lastLeagueGameId()).toBe("sg_1");
    expect(readSeasonGameProgress("sg_1")).toEqual({ ...left, updated: expect.any(Number) });
    expect(readStartedGame()).toBeNull();
  });

  it("does not continue a league game that was not the one kept", () => {
    leaveLeagueGame();
    markOtherGameStarted();
    expect(continueLeagueGame("sg_2", 0)).toBe(false);
    expect(lastLeagueGameId()).toBeNull();
  });

  it.each([
    { left: 0, own: 1, managed: 1, why: "was left with the other team" },
    { left: 0, own: null, managed: null, why: "has no team of the player's" },
    { left: null, own: 1, managed: null, why: "was only watched" },
  ] as const)("continues with team $managed when it $why", ({ left, own, managed }) => {
    leaveLeagueGame();
    const kept = readSeasonGameProgress("sg_1")!;
    writeSeasonGameProgress({ ...kept, setup: { ...kept.setup, managedTeam: left } });
    expect(continueLeagueGame("sg_1", own)).toBe(true);
    expect(readSeasonGameProgress("sg_1")?.setup.managedTeam).toBe(managed);
  });

  it("says how each game was left", () => {
    leaveLeagueGame();
    expect(keptLeagueGame("sg_1")).toEqual({ inning: 4, score: [2, 1], choice: "manage" });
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
  const open = (from: SaveRecord, signal = new AbortController().signal) =>
    continueLeagueGameFromSave(from, signal);
  const leagueSave = save({}, { inning: 3, gameInstanceId: "sg_1" });
  const found = (game: Partial<LeagueGame>) =>
    vi.mocked(loadLeagueGame).mockResolvedValue(game as LeagueGame);

  beforeEach(() => {
    localStorage.clear();
    vi.mocked(loadLeagueGame).mockReset();
  });

  it("counts a game that is over first, so that it isn't taken back", async () => {
    leaveLeagueGame();
    found({ status: "open", playersSide: 0 });
    vi.mocked(countFinishedLeagueGames).mockImplementationOnce(async () => {
      found({ status: "finished" } as never);
    });
    expect(await open(leagueSave)).toEqual({ status: "not_playable" });
  });

  it("takes the league game back to the save", async () => {
    leaveLeagueGame();
    found({ status: "open", playersSide: 0 });
    expect(await open(leagueSave)).toEqual({ status: "continued", seasonGameId: "sg_1" });
    expect(lastLeagueGameId()).toBe("sg_1");
    expect(readSeasonGameProgress("sg_1")).toMatchObject({
      seed: "fromsave",
      setup: { managedTeam: 0, managerMode: true, seasonGameId: "sg_1" },
      stateSnapshot: { state: { inning: 3 }, rngState: 7 },
    });
  });

  describe("when the kept game is further along", () => {
    const keepAtPitch = (pitchKey: number) =>
      writeSeasonGameProgress({
        ...readSeasonGameProgress("sg_1")!,
        stateSnapshot: { state: makeState({ inning: 4, pitchKey }), rngState: 42 },
      });
    beforeEach(() => {
      leaveLeagueGame();
      keepAtPitch(90);
      found({ status: "open", playersSide: 0 });
    });
    afterEach(() => vi.unstubAllGlobals());

    it("goes back only when the player says so", async () => {
      const confirm = vi.fn(() => false);
      vi.stubGlobal("confirm", confirm);
      expect(await open(leagueSave)).toEqual({ status: "declined" });
      expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/inning 4.*inning 3/));
      expect(keptLeagueGame("sg_1")?.inning).toBe(4);

      confirm.mockReturnValue(true);
      expect(await open(leagueSave)).toMatchObject({ status: "continued" });
      expect(keptLeagueGame("sg_1")?.inning).toBe(3);
    });
  });

  it("changes nothing once the player has chosen something else", async () => {
    leaveLeagueGame();
    found({ status: "open", playersSide: 0 });
    const lookup = new AbortController();
    const opened = open(leagueSave, lookup.signal);
    lookup.abort();
    await expect(opened).rejects.toThrow();
    expect(keptLeagueGame("sg_1")?.inning).toBe(4);
  });

  it("fails when the game can't be kept", async () => {
    found({ status: "open", playersSide: 0 });
    const full = vi.spyOn(localStorage, "setItem").mockImplementation(() => {
      throw new Error("full");
    });
    await expect(open(leagueSave)).rejects.toThrow("No room");
    full.mockRestore();
  });

  it("manages the player's own team, whatever side an older save names", async () => {
    found({ status: "open", playersSide: 1 });
    await open(leagueSave);
    expect(readSeasonGameProgress("sg_1")?.setup.managedTeam).toBe(1);
  });

  it("stays watched when the save was", async () => {
    found({ status: "open", playersSide: 1 });
    await open(save({ managedTeam: null }, { gameInstanceId: "sg_1" }));
    expect(keptLeagueGame("sg_1")?.choice).toBe("watch");
  });

  it("keeps a game without the player's team watched, whatever an older save says", async () => {
    found({ status: "open", playersSide: null });
    await open(leagueSave);
    expect(keptLeagueGame("sg_1")).toMatchObject({ inning: 3, choice: "watch" });
  });

  it.each(["finished", "season_over", "not_yet", "unknown"] as const)(
    "changes nothing when the game is %s",
    async (status) => {
      leaveLeagueGame();
      found({ status });
      expect(await open(leagueSave)).toEqual({ status: "not_playable" });
      expect(keptLeagueGame("sg_1")?.inning).toBe(4);
    },
  );

  it("leaves other saves and finished ones alone", async () => {
    expect(await open(save({}, { gameInstanceId: "gi_1" }))).toEqual({ status: "not_playable" });
    const final = save({}, { gameInstanceId: "sg_1", gameOver: true });
    expect(await open(final)).toEqual({ status: "not_playable" });
    expect(loadLeagueGame).not.toHaveBeenCalled();
  });
});
