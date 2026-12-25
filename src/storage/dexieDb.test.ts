import "fake-indexeddb/auto";

import { advance, createGame, keepUp, saveGame, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import {
  batterGameStatsV1CollectionConfig,
  completedGamesV1CollectionConfig,
  pitcherGameStatsV1CollectionConfig,
} from "@feat/careerStats/storage/schemaV1";
import {
  playersV1CollectionConfig,
  teamsV1CollectionConfig,
} from "@feat/customTeams/storage/schemaV1";
import {
  engineEventsCollectionConfig,
  engineGamesCollectionConfig,
} from "@feat/engineGames/storage/schema";
import { seasonGamesCollectionConfig } from "@feat/league/storage/seasonGamesSchema";
import { seasonPlayerStateCollectionConfig } from "@feat/league/storage/seasonPlayerStateSchema";
import { seasonsCollectionConfig } from "@feat/league/storage/seasonsSchema";
import { seasonTeamsCollectionConfig } from "@feat/league/storage/seasonTeamsSchema";
import { eventsV1CollectionConfig, savesV1CollectionConfig } from "@feat/saves/storage/schemaV1";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { BallgameDexieDb } from "./dexieDb";
import type { EngineEventsRecord, EngineGameRecord, SeasonGameRecord, SeasonRecord } from "./types";

const configs = {
  saves: savesV1CollectionConfig,
  events: eventsV1CollectionConfig,
  teams: teamsV1CollectionConfig,
  players: playersV1CollectionConfig,
  completedGames: completedGamesV1CollectionConfig,
  batterGameStats: batterGameStatsV1CollectionConfig,
  pitcherGameStats: pitcherGameStatsV1CollectionConfig,
  seasons: seasonsCollectionConfig,
  seasonTeams: seasonTeamsCollectionConfig,
  seasonGames: seasonGamesCollectionConfig,
  seasonPlayerState: seasonPlayerStateCollectionConfig,
  engineGames: engineGamesCollectionConfig,
  engineEvents: engineEventsCollectionConfig,
};

const season: SeasonRecord = {
  id: "season-1",
  name: "Test Season",
  status: "active",
  createdAt: 1000,
  preset: "mini",
  seasonLength: "sprint",
  masterSeed: "seed",
  leagues: [{ id: "league-1", name: "East", teamIds: ["home", "away"], dhEnabled: false }],
  currentGameDay: 3,
  rulesetVersion: 1,
};

const seasonGame: SeasonGameRecord = {
  id: "game-1",
  seasonId: season.id,
  gameDay: 3,
  homeSeasonTeamId: "home",
  awaySeasonTeamId: "away",
  seriesId: "series-1",
  status: "in_progress",
  derivedSeed: "game-seed",
};

let db: BallgameDexieDb;

beforeEach(async () => {
  db = new BallgameDexieDb("dexie-foundation-test");
  await db.open();
});

afterEach(async () => {
  await db.delete();
});

describe("inactive Dexie storage foundation", () => {
  it("opens all 14 tables with the existing collection indexes", () => {
    expect(db.tables.map((table) => table.name).sort()).toEqual(
      [...Object.keys(configs), "migrationMetadata"].sort(),
    );
    for (const [name, { schema }] of Object.entries(configs)) {
      const table = db.table(name);
      const indexes = (schema.indexes ?? []).map((index) =>
        typeof index === "string" ? index : `[${index.join("+")}]`,
      );
      expect(table.schema.primKey.name, name).toBe(schema.primaryKey);
      expect(table.schema.indexes.map((index) => index.name).sort(), name).toEqual(indexes.sort());
    }
    expect(db.migrationMetadata.schema.primKey.name).toBe("id");
  });

  it("persists season and engine records and their indexes after reopening", async () => {
    const initial = startRunning(createGame(testSetup(1)));
    const result = advance(initial.game, { until: "pitch" });
    const saved = saveGame(keepUp(initial, result));
    const game: EngineGameRecord = {
      id: seasonGame.id,
      seasonGameId: seasonGame.id,
      status: "live",
      updated: 2000,
      format: saved.format,
      body: { game: saved, app: { name: "Test Game" } },
    };
    const events: EngineEventsRecord = {
      id: "game-1:1:0",
      gameId: game.id,
      inning: 1,
      batting: 0,
      events: result.events,
    };

    await db.seasons.put(season);
    await db.seasonGames.put(seasonGame);
    await db.engineGames.put(game);
    await db.engineEvents.put(events);
    db.close();
    await db.open();

    expect(await db.seasons.get(season.id)).toEqual(season);
    expect(await db.seasonGames.where("seasonId").equals(season.id).toArray()).toEqual([
      seasonGame,
    ]);
    expect(await db.engineGames.where("seasonGameId").equals(seasonGame.id).first()).toEqual(game);
    expect(await db.engineEvents.where("gameId").equals(game.id).toArray()).toEqual([events]);
  });

  it("rolls back changes across tables when a transaction fails", async () => {
    await db.seasons.put(season);

    await expect(
      db.transaction("rw", db.seasons, db.seasonGames, db.migrationMetadata, async () => {
        await db.seasons.update(season.id, { currentGameDay: 4 });
        await db.seasonGames.put(seasonGame);
        await db.migrationMetadata.put({ id: "test", value: { copied: true } });
        throw new Error("interrupted");
      }),
    ).rejects.toThrow("interrupted");

    expect(await db.seasons.get(season.id)).toEqual(season);
    expect(await db.seasonGames.get(seasonGame.id)).toBeUndefined();
    expect(await db.migrationMetadata.get("test")).toBeUndefined();
  });
});
