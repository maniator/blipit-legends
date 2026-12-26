import "fake-indexeddb/auto";

import { newEngine } from "@feat/gameplay/engineAdapter";
import { settleActiveSeasons } from "@feat/league/utils/settleSeason";
import {
  clearSeasonGameProgress,
  dropClosedSeasonGames,
  lastSeasonGameId,
  noteKeptEngineGames,
  readSeasonGameProgress,
  writeSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import type { RxCollection } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { readStoredDocs } from "@storage/storedDocs";
import type { GameSaveSetup } from "@storage/types";
import { createTestDb } from "@test/helpers/db";
import { makeRosterSnapshot } from "@test/helpers/league";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { countFinishedLeagueGames } from "./finishNewEngineGame";

const disk = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: async () => disk.db,
}));

let db: BallgameDb;
const setup: GameSaveSetup = {
  strategy: "balanced",
  managedTeam: null,
  managerMode: false,
  awayTeam: "ct_away",
  homeTeam: "ct_home",
};

const addGame = async (id: string) => {
  await db.seasonGames.insert({
    id,
    seasonId: "s_1",
    gameDay: 0,
    homeSeasonTeamId: "st_home",
    awaySeasonTeamId: "st_away",
    seriesId: "ser",
    status: "scheduled",
    boxscore: null,
    derivedSeed: "a1",
    completedAt: null,
    claimedBy: null,
  });
};

/** A league game as the game page stores it, left after `pitches` or played to its end. */
const keepGame = async (id: string, pitches: number) => {
  const teams: [string, string] = ["ct_away", "ct_home"];
  const game = startNewEngineGame(1, { teams, gameInstanceId: id });
  const labels = { name: id, seed: "a1", createdAt: 5, setup: { ...setup, seasonGameId: id } };
  const keeper = newEngine.begin(game.session(), labels, () => {})!;
  if (pitches === Infinity) game.playOut();
  else for (let i = 0; i < pitches; i++) game.pitch();
  keeper.keep(game.session(), labels);
  await keeper.stop();
  return game.view();
};

/**
 * Lets the app write `writes` times. After that nothing reaches the disk, as when the app closes.
 * The function returned undoes it.
 */
const closeAfter = ({ collections }: BallgameDb, writes: number): (() => void) => {
  let written = 0;
  const spies = Object.values(collections).map((collection) => {
    const { storageInstance } = collection as RxCollection;
    const write = storageInstance.bulkWrite.bind(storageInstance);
    return vi.spyOn(storageInstance, "bulkWrite").mockImplementation((...args) => {
      if (written++ < writes) return write(...args);
      return Promise.reject(new Error("the app closed"));
    });
  });
  return () => {
    for (const spy of spies) spy.mockRestore();
  };
};

const statusOf = async (id: string) => (await readStoredDocs(db.engineGames, [id]))[0]?.status;

beforeEach(async () => {
  localStorage.clear();
  db = await createTestDb(getRxStorageMemory());
  disk.db = db;
  await db.seasons.insert({
    id: "s_1",
    name: "Spring",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "m",
    leagues: [],
    currentGameDay: 0,
    rulesetVersion: 1,
  });
  for (const key of ["home", "away"])
    await db.seasonTeams.insert({
      id: `st_${key}`,
      seasonId: "s_1",
      customTeamId: `ct_${key}`,
      leagueId: "lg",
      rosterSnapshot: makeRosterSnapshot(key),
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    });
});

afterEach(async () => {
  await db.close();
});

describe("league games on the new engine, when the league pages open", () => {
  it.each([
    { id: "sg_first", wins: [0, 1] },
    // Its id looks different, and the final is not part of the standings.
    { id: "s_1:final:1", wins: [0, 0] },
  ])(
    "counts one that was over when the app closed, once ($id)",
    async ({ id, wins }) => {
      await addGame(id);
      await addGame("sg_later");
      const { score } = await keepGame(id, Infinity);
      expect(await statusOf(id)).toBe("final");

      // Opening another game's address doesn't settle this one.
      await countFinishedLeagueGames(db, "sg_later");
      expect(await statusOf(id)).toBe("final");
      await countFinishedLeagueGames(db, id);
      await countFinishedLeagueGames(db);

      const [result] = await readStoredDocs(db.seasonGames, [id]);
      expect(result).toMatchObject({
        status: "completed",
        boxscore: { awayScore: score[0], homeScore: score[1], officialScore: expect.anything() },
      });
      expect(await db.completedGames.find().exec()).toHaveLength(1);
      expect(await db.batterGameStats.find().exec()).not.toHaveLength(0);
      expect(await statusOf(id)).toBe("settled");
      const teams = await readStoredDocs(db.seasonTeams, ["st_away", "st_home"]);
      expect(teams.map((team) => team.wins).sort()).toEqual(wins);
    },
    30_000,
  );

  it("counts everything once, wherever the app closed while it was counted", async () => {
    let isDone = false;
    let rows = 0;
    let writes = 0;
    // As long as it hasn't been played, the season goes on.
    await addGame("sg_later");
    for (; !isDone; writes++) {
      const id = `sg_${writes}`;
      await addGame(id);
      await keepGame(id, Infinity);

      const giveBackDisk = closeAfter(db, writes);
      await countFinishedLeagueGames(db).catch(() => {});
      giveBackDisk();
      // From there on it only cleans up, one write for each half inning.
      isDone = (await statusOf(id)) === "settled";
      await countFinishedLeagueGames(db);
      await settleActiveSeasons(db);

      expect(await statusOf(id)).toBe("settled");
      expect(await db.completedGames.count().exec()).toBe(writes + 1);
      const stats = await db.batterGameStats.find({ selector: { gameId: id } }).exec();
      rows ||= stats.length;
      expect(stats).toHaveLength(rows);
      const teams = await readStoredDocs(db.seasonTeams, ["st_away", "st_home"]);
      expect(teams.reduce((sum, { wins }) => sum + wins, 0)).toBe(writes + 1);
      expect(teams.reduce((sum, { losses }) => sum + losses, 0)).toBe(writes + 1);
    }
    expect(writes).toBeGreaterThan(5);
  }, 60_000);

  it("names a champion when the last game of a season was watched", async () => {
    await addGame("sg_last");
    const { score, teams } = await keepGame("sg_last", Infinity);
    await countFinishedLeagueGames(db);
    const winner = teams[score[1] > score[0] ? 1 : 0].replace("ct_", "st_");
    expect((await readStoredDocs(db.seasons, ["s_1"]))[0]).toMatchObject({
      status: "complete",
      championTeamId: winner,
    });
  });

  it("finds a game that was left when only the database still has it", async () => {
    await addGame("sg_1");
    const { pitchKey } = await keepGame("sg_1", 20);
    expect(readSeasonGameProgress("sg_1")).toBeNull();

    await noteKeptEngineGames(db);
    const note = readSeasonGameProgress("sg_1")!;
    expect(note.stateSnapshot.state.pitchKey).toBe(pitchKey);
    expect(note.engineGame?.stored).toBe(true);
    // Finding it doesn't make it the game that was played last.
    expect(lastSeasonGameId()).toBeNull();

    // What the page noted when it closed may be further than the database.
    writeSeasonGameProgress({ ...note, seed: "noted" });
    await noteKeptEngineGames(db);
    expect(readSeasonGameProgress("sg_1")?.seed).toBe("noted");
    await countFinishedLeagueGames(db);
    expect(await statusOf("sg_1")).toBe("live");
  });

  it("goes on with a game that the browser has no room to note", async () => {
    await addGame("sg_1");
    const { pitchKey } = await keepGame("sg_1", 20);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });
    await noteKeptEngineGames(db);
    setItem.mockRestore();
    expect(readSeasonGameProgress("sg_1")?.stateSnapshot.state.pitchKey).toBe(pitchKey);
    clearSeasonGameProgress("sg_1");
    expect(readSeasonGameProgress("sg_1")).toBeNull();
  });

  it("leaves alone which game was last, and games that have a result", async () => {
    await addGame("sg_1");
    await addGame("sg_2");
    await keepGame("sg_1", 5);
    await noteKeptEngineGames(db);
    writeSeasonGameProgress(readSeasonGameProgress("sg_1")!);
    await keepGame("sg_2", 5);
    const doc = await db.seasonGames.findOne("sg_2").exec();
    await doc!.patch({ status: "completed", boxscore: { homeScore: 1, awayScore: 0 } });
    await noteKeptEngineGames(db);
    expect(lastSeasonGameId()).toBe("sg_1");
    expect(readSeasonGameProgress("sg_2")).toBeNull();
  });

  it("drops a game that was left once it has another result, note or no note", async () => {
    await addGame("sg_1");
    await keepGame("sg_1", 20);
    await dropClosedSeasonGames();
    expect(await statusOf("sg_1")).toBe("live");
    const doc = await db.seasonGames.findOne("sg_1").exec();
    await doc!.patch({ status: "completed", boxscore: { homeScore: 1, awayScore: 0 } });
    await dropClosedSeasonGames();
    expect(await statusOf("sg_1")).toBeUndefined();
    await noteKeptEngineGames(db);
    expect(readSeasonGameProgress("sg_1")).toBeNull();
  });
});
