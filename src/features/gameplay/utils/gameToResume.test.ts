import { keepLeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { keepStartedGame } from "@feat/saves/storage/startedGame";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SaveRecord } from "@storage/types";
import { makeState } from "@test/testHelpers";

import { findGameToResume, hasGameToResume } from "./gameToResume";

const season = vi.hoisted(() => ({
  last: null as string | null,
  kept: true,
  open: true,
  state: undefined as unknown,
}));
vi.mock("@feat/leagues/storage/seasonGameProgress", () => ({
  lastSeasonGameId: () => season.last,
  readSeasonGameProgress: () =>
    season.kept
      ? { setup: { seasonGameId: season.last }, stateSnapshot: { state: season.state } }
      : null,
  isSeasonGameOpen: async () => season.open,
}));
vi.mock("@feat/saves/storage/saveStore", () => ({ SaveStore: { listSaves: vi.fn() } }));

const saveAt = (id: string, gameOver: boolean, progressIdx = 9): SaveRecord => ({
  id,
  name: id,
  seed: "abc",
  homeTeamId: "h",
  awayTeamId: "a",
  createdAt: 1,
  updatedAt: 1,
  progressIdx,
  setup: {
    strategy: "balanced",
    managedTeam: null,
    managerMode: false,
    homeTeam: "h",
    awayTeam: "a",
  },
  stateSnapshot: { state: makeState({ gameOver }), rngState: 1 },
  schemaVersion: 1,
});

describe("hasGameToResume", () => {
  beforeEach(() => {
    sessionStorage.clear();
    Object.assign(season, { last: null, kept: true, open: true, state: makeState() });
    vi.mocked(SaveStore.listSaves).mockResolvedValue([]);
  });

  it("is false without any game", async () => {
    expect(await hasGameToResume()).toBe(false);
  });

  it.each([
    { gameOver: false, found: true },
    { gameOver: true, found: false },
  ])("goes by the save the game page opens (over: $gameOver)", async ({ gameOver, found }) => {
    vi.mocked(SaveStore.listSaves).mockResolvedValue([
      saveAt("last", gameOver),
      saveAt("older", !gameOver),
    ]);
    expect(await hasGameToResume()).toBe(found);
  });

  it("goes by where this tab's game was left, when its save is behind", async () => {
    vi.mocked(SaveStore.listSaves).mockResolvedValue([saveAt("mine", false)]);
    const { id, seed, setup, stateSnapshot } = saveAt("mine", true);
    keepLeftGame({ id, seed, setup, progressIdx: 12, stateSnapshot: stateSnapshot! });
    expect(await hasGameToResume()).toBe(false);
  });

  it.each([
    { stored: false, found: true },
    { stored: true, found: false },
  ])("knows a game on the new engine without a save (had one: $stored)", async (left) => {
    const { id, seed, setup, stateSnapshot } = saveAt("mine", false);
    const engineGame = { game: {} as never, stored: left.stored, name: id, createdAt: 1 };
    keepLeftGame({ id, seed, setup, progressIdx: 1, stateSnapshot: stateSnapshot!, engineGame });
    expect(await hasGameToResume()).toBe(left.found);
  });

  it("finds a game whose first save was cut off", async () => {
    const setup = { seed: "abc", playerOverrides: {} } as Parameters<
      typeof keepStartedGame
    >[0]["setup"];
    keepStartedGame({ saveId: "s", gameInstanceId: "g", setup });
    expect(await hasGameToResume()).toBe(true);
  });

  it.each([
    { kept: true, open: true, found: true },
    { kept: true, open: false, found: false },
    { kept: false, open: true, found: false },
  ])("goes by the league game played last (kept: $kept, open: $open)", async (now) => {
    vi.mocked(SaveStore.listSaves).mockResolvedValue([saveAt("other", false)]);
    Object.assign(season, now, { last: "sg_1" });
    expect(await hasGameToResume()).toBe(now.found);
  });
});

describe("which game Resume goes on with", () => {
  const teamLabels: [string, string] = ["Hawks", "Foxes"];
  beforeEach(() => {
    sessionStorage.clear();
    Object.assign(season, { last: null, kept: true, open: true, state: makeState() });
    vi.mocked(SaveStore.listSaves).mockResolvedValue([]);
  });

  // The owner: the button should say when it is a league game, and who is playing.
  it("tells a league game from an exhibition game, and who plays", async () => {
    season.last = "s:12";
    season.state = makeState({ teamLabels });
    expect(await findGameToResume()).toEqual({ isLeagueGame: true, teams: teamLabels });

    season.last = null;
    const save = saveAt("mine", false);
    save.stateSnapshot!.state.teamLabels = teamLabels;
    vi.mocked(SaveStore.listSaves).mockResolvedValue([save]);
    expect(await findGameToResume()).toEqual({ isLeagueGame: false, teams: teamLabels });
  });

  it("knows a game that has only just been started", async () => {
    const setup = {
      seed: "abc",
      playerOverrides: {},
      awayTeamLabel: "Hawks",
      homeTeamLabel: "Foxes",
    } as Parameters<typeof keepStartedGame>[0]["setup"];
    keepStartedGame({ saveId: "s", gameInstanceId: "g", setup });
    expect(await findGameToResume()).toEqual({ isLeagueGame: false, teams: teamLabels });
  });

  it("names nobody rather than showing an id", async () => {
    const save = saveAt("old", false);
    save.stateSnapshot!.state.teamLabels = ["ct_a1b2", "Foxes"];
    vi.mocked(SaveStore.listSaves).mockResolvedValue([save]);
    expect(await findGameToResume()).toEqual({ isLeagueGame: false, teams: null });
  });
});
