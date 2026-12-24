import "fake-indexeddb/auto";

import { advance, createGame, keepUp, saveGame, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { BallgameDexieDb } from "./dexieDb";
import { copyRxCollectionsForTesting, ISOLATED_COPY_MARKER } from "./isolatedRxCopy";

const names = [
  "saves",
  "events",
  "teams",
  "players",
  "completedGames",
  "batterGameStats",
  "pitcherGameStats",
  "seasons",
  "seasonTeams",
  "seasonGames",
  "seasonPlayerState",
  "engineGames",
  "engineEvents",
] as const;

const records = Object.fromEntries(
  names.map((name) => [name, { id: `${name}-1`, nested: { name, values: [0, null, false] } }]),
);

function fakeSource(): BallgameDb {
  const collections = Object.fromEntries(
    names.map((name) => [
      name,
      {
        find: () => ({
          exec: async () => [
            {
              primary: records[name].id,
              toMutableJSON: () => ({
                ...structuredClone(records[name]),
                _deleted: false,
                _attachments: {},
                _meta: { lwt: 1 },
                _rev: "1-test",
              }),
            },
          ],
        }),
      },
    ]),
  );
  return { collections } as unknown as BallgameDb;
}

let destination: BallgameDexieDb;

beforeEach(async () => {
  destination = new BallgameDexieDb("isolated-copy-test");
  await destination.open();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await destination.delete();
});

describe("isolated RxDB copy", () => {
  it("copies every logical document and ID from all 13 collections", async () => {
    await copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true });

    for (const name of names) {
      expect(await destination.table(name).toArray(), name).toEqual([records[name]]);
    }
    expect(await destination.migrationMetadata.get(ISOLATED_COPY_MARKER)).toBeDefined();
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true }),
    ).rejects.toThrow(/not empty/i);
    expect(await destination.engineEvents.toArray()).toEqual([records.engineEvents]);
  });

  it("copies logical documents from an isolated real RxDB source", async () => {
    const source = await createTestDb(getRxStorageMemory());
    try {
      const season = {
        id: "season",
        name: "Season",
        status: "active" as const,
        createdAt: 1,
        preset: "mini" as const,
        seasonLength: "sprint" as const,
        masterSeed: "seed",
        leagues: [],
        currentGameDay: 3,
        rulesetVersion: 1,
      };
      const running = startRunning(createGame(testSetup(1)));
      const result = advance(running.game, { until: "pitch" });
      const saved = saveGame(keepUp(running, result));
      const game = {
        id: "game",
        seasonGameId: "game",
        status: "live" as const,
        updated: 2,
        format: saved.format,
        body: { game: saved, app: { name: "Game" } },
      };
      const events = {
        id: "game:1:0",
        gameId: game.id,
        inning: 1,
        batting: 0 as const,
        events: result.events,
      };
      await source.seasons.insert(season);
      await source.engineGames.insert(game);
      await source.engineEvents.insert(events);
      await copyRxCollectionsForTesting(source, destination, { sourceQuiesced: true });
      expect(await destination.seasons.get(season.id)).toEqual(season);
      expect(await destination.engineGames.get(game.id)).toEqual(game);
      expect(await destination.engineEvents.get(events.id)).toEqual(events);
      expect((await source.seasons.findOne(season.id).exec())?.toJSON()).toEqual(season);
      expect((await source.engineGames.findOne(game.id).exec())?.toJSON()).toEqual(game);
    } finally {
      await source.close();
    }
  });

  it("rejects a destination with any existing data without changing it", async () => {
    await destination.seasons.put({
      id: "existing",
      name: "Keep",
      status: "active",
      createdAt: 1,
      preset: "mini",
      seasonLength: "sprint",
      masterSeed: "seed",
      leagues: [],
      currentGameDay: 0,
      rulesetVersion: 1,
    });
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true }),
    ).rejects.toThrow(/not empty/i);
    expect(await destination.seasons.count()).toBe(1);
    expect(await destination.migrationMetadata.count()).toBe(0);
    expect(await destination.saves.count()).toBe(0);
  });

  it("rolls back every table and marker when a later destination write fails", async () => {
    destination.engineEvents.hook("creating", () => {
      throw new Error("disk full");
    });
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true }),
    ).rejects.toThrow("disk full");
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });

  it("rolls back all copied tables if readback differs", async () => {
    destination.engineEvents.hook("creating", (_key, record) => {
      record.gameId = "unexpected";
    });
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true }),
    ).rejects.toThrow(/verification failed/i);
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });

  it("rolls back all copied tables if the marker cannot be written", async () => {
    vi.spyOn(destination.migrationMetadata, "add").mockRejectedValue(new Error("marker failed"));
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, { sourceQuiesced: true }),
    ).rejects.toThrow("marker failed");
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });

  it("rejects inconsistent source IDs before writing", async () => {
    const source = fakeSource();
    vi.spyOn(source.collections.saves, "find").mockReturnValue({
      exec: async () => [
        {
          primary: "different",
          toMutableJSON: () => ({ id: "save-1", _deleted: false, _attachments: {} }),
        },
      ],
    } as never);
    await expect(
      copyRxCollectionsForTesting(source, destination, { sourceQuiesced: true }),
    ).rejects.toThrow(/inconsistent/i);
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });

  it("rejects attachments rather than silently dropping them", async () => {
    const source = fakeSource();
    vi.spyOn(source.collections.saves, "find").mockReturnValue({
      exec: async () => [
        {
          primary: "save-1",
          toMutableJSON: () => ({
            id: "save-1",
            _deleted: false,
            _attachments: { file: { length: 5 } },
          }),
        },
      ],
    } as never);
    await expect(
      copyRxCollectionsForTesting(source, destination, { sourceQuiesced: true }),
    ).rejects.toThrow(/inconsistent/i);
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });

  it("requires the caller to explicitly acknowledge source quiescence", async () => {
    await expect(
      copyRxCollectionsForTesting(fakeSource(), destination, {
        sourceQuiesced: false as true,
      }),
    ).rejects.toThrow(/quiescen/i);
    for (const table of destination.tables) expect(await table.count(), table.name).toBe(0);
  });
});
