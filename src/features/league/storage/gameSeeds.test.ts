/** A league game that is played again from its stored seed is the same game, play by play. */
import "fake-indexeddb/auto";

import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import { makeLeagueStore } from "./leagueStore";
import type { SeasonGameRecord } from "./types";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const COLLECTIONS = ["seasons", "seasonTeams", "seasonGames", "seasonPlayerState"] as const;
const store = makeLeagueStore(() => getDb());
let db: BallgameDb;

const openDb = async () => {
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
};
afterEach(() => db.close());

it("plays the same games again from the seeds on the schedule, and others from new seeds", async () => {
  await openDb();
  const { id } = await store.quickStart({
    masterSeed: "again",
    dhEnabled: true,
    autogenOptions: { count: 8, theme: "classic", parity: "balanced" },
  });
  const saved = await Promise.all(
    COLLECTIONS.map(async (name) => (await db[name].find().exec()).map((doc) => doc.toJSON())),
  );

  /** The first day of the season as it was saved, on the real engine. */
  const playFirstDay = async (seedOf: (game: SeasonGameRecord) => string) => {
    await db.close();
    await openDb();
    for (const [i, name] of COLLECTIONS.entries()) {
      const rows = saved[i].map((row) =>
        name === "seasonGames"
          ? { ...row, derivedSeed: seedOf(row as unknown as SeasonGameRecord) }
          : row,
      );
      await db[name].bulkInsert(rows as never[]);
    }
    await store.simulateNextDay(id);
    const played = await store.getSeasonGames(id, "completed");
    expect(played.length).toBeGreaterThan(1);
    return played
      .sort((a, b) => a.id.localeCompare(b.id))
      .map(({ boxscore }) => JSON.stringify(boxscore));
  };

  const first = await playFirstDay(({ derivedSeed }) => derivedSeed);
  expect(await playFirstDay(({ derivedSeed }) => derivedSeed)).toEqual(first);
  const others = await playFirstDay(({ derivedSeed }) =>
    ((parseInt(derivedSeed, 36) ^ 1) >>> 0).toString(36),
  );
  others.forEach((game, i) => expect(game).not.toBe(first[i]));
}, 120_000);
