/** Teams without marked starters, in league games that are really played on the new engine. */
import "fake-indexeddb/auto";

import { NEW_ENGINE_KEY } from "@feat/gameplay/engineAdapter/switch";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeRosterSnapshot } from "@test/helpers/league";

import { runHeadlessGame } from "./runHeadlessGame";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

const ARMS = 8;
let db: BallgameDb;

/** `key` names the team and the role of all its pitchers. */
const addTeam = async (key: string, pitchingRole?: "RP" | "SP/RP") => {
  const roster = makeRosterSnapshot(key);
  const pitchers = Array.from({ length: ARMS }, (_, i) => ({
    ...roster.pitchers[0],
    id: `${key}_${i + 1}`,
    name: `${key} ${i + 1}`,
    pitchingRole,
  }));
  await db.seasonTeams.insert({
    id: `st_${key}`,
    seasonId: "s_1",
    customTeamId: `ct_${key}`,
    leagueId: "lg",
    rosterSnapshot: { ...roster, pitchers },
    wins: 0,
    losses: 0,
    ties: 0,
    runDifferential: 0,
  });
  await db.seasonPlayerState.bulkInsert(
    pitchers.map(({ id }) => ({
      id: `s_1:st_${key}:${id}`,
      seasonId: "s_1",
      seasonTeamId: `st_${key}`,
      playerId: id,
      pitcherDaysRest: 4,
      pitcherAvailability: 1,
      pitcherStartsThisSeason: 0,
    })),
  );
};

beforeAll(async () => {
  localStorage.setItem(NEW_ENGINE_KEY, "1");
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  await db.seasons.insert({
    id: "s_1",
    name: "Rotation",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "m",
    leagues: [],
    currentGameDay: 0,
    rulesetVersion: 1,
  });
});

afterAll(async () => {
  localStorage.removeItem(NEW_ENGINE_KEY);
  await db.close();
});

it.each([
  ["unmarked", undefined, "relievers", "RP"],
  ["both", "SP/RP", "others", undefined],
] as const)(
  "five pitchers take turns, always rested (%s against %s)",
  async (away, awayRole, home, homeRole) => {
    await addTeam(away, awayRole);
    await addTeam(home, homeRole);
    const starters: Record<string, string[]> = { [away]: [], [home]: [] };
    const gameOf = (day: number) => ({
      id: `sg_${away}_${day}`,
      seasonId: "s_1",
      gameDay: day,
      homeSeasonTeamId: `st_${home}`,
      awaySeasonTeamId: `st_${away}`,
      seriesId: "ser",
      status: "scheduled" as const,
      boxscore: null,
      derivedSeed: `${away}${day}`,
      completedAt: null,
      claimedBy: null,
    });
    // One more than is played, so that the season goes on.
    await db.seasonGames.bulkInsert([0, 1, 2, 3, 4, 5, 6].map(gameOf));
    for (let day = 0; day < 6; day++) {
      const before = await db.seasonPlayerState.find().exec();
      const rest = new Map(before.map((s) => [s.playerId, s.pitcherAvailability]));
      await runHeadlessGame({ seasonGameId: gameOf(day).id, claimToken: "t" });

      const rows = await db.seasonPlayerState.find().exec();
      for (const { playerId, pitcherStartsThisSeason } of rows) {
        const was = before.find((s) => s.playerId === playerId)!.pitcherStartsThisSeason;
        if (pitcherStartsThisSeason === was) continue;
        starters[playerId.split("_")[0]].push(playerId.split("_")[1]);
        expect(rest.get(playerId)).toBeGreaterThanOrEqual(0.7);
      }
    }
    expect(starters).toEqual({
      [away]: ["1", "2", "3", "4", "5", "1"],
      [home]: ["1", "2", "3", "4", "5", "1"],
    });
  },
  60_000,
);
