/** Filling a team must not change anybody who is on it. */
import { FULL_ROSTER, generateLeagueTeams, rosterSize } from "@blipit/league";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { TeamPlayer } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import { _resetLockCacheForTests, makeCustomTeamStore } from "./customTeamStore";
import { CustomTeamLockedError } from "./errors";
import { fillTeam } from "./fillTeam";

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

beforeEach(async () => {
  _resetLockCacheForTests();
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
});
afterEach(async () => {
  await db.close();
});

const oldLeagueTeam = async () => {
  const [team] = generateLeagueTeams({
    ...{ count: 1, theme: "classic", parity: "mixed", masterSeed: "m", autogenSubSeed: "s" },
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  });
  const { id: _id, ...input } = team;
  return store.createCustomTeam(input);
};

/** As the starting teams were stored until they had 26 players. */
const oldDemoTeam = async () => {
  const { name, city, abbreviation, lineup, bench, pitchers } = DEMO_TEAMS[1];
  const withIds = (players: typeof lineup, section: string) =>
    players.map((player, i) => ({ ...player, id: `demo_${section}${i}` }) as TeamPlayer);
  return store.createCustomTeam({
    ...{ name, city, abbreviation },
    roster: {
      lineup: withIds(lineup, "l"),
      bench: withIds(bench, "b").map((player, i) =>
        i === 0 ? { ...player, position: "3B" } : player,
      ),
      pitchers: withIds(pitchers, "p").slice(0, 4),
    },
  });
};

/** Every save of a team writes new times for all of its players. */
const stored = async (teamId: string) =>
  (await db.players.find({ selector: { teamId } }).exec()).map((doc) => ({
    ...doc.toJSON(),
    createdAt: "",
    updatedAt: "",
  }));

it.each([
  ["league", oldLeagueTeam],
  ["demo", oldDemoTeam],
])("fills an old %s team to 26 and leaves every stored player as it was", async (_kind, make) => {
  const id = await make();
  const before = await stored(id);
  const joined = await fillTeam(store, id);
  expect(joined).toBe(26 - before.length);
  const after = new Map((await stored(id)).map((player) => [player.id, player]));
  expect(after.size).toBe(26);
  for (const player of before) expect(after.get(player.id)).toEqual(player);

  const { roster } = (await store.getCustomTeam(id))!;
  const numbers = [...after.values()].map(({ jerseyNumber }) => jerseyNumber);
  expect(new Set(numbers).size).toBe(26);
  expect([...after.values()].every(({ look }) => look)).toBe(true);
  expect(roster.bench!.some(({ position }) => position === "C")).toBe(true);
  expect(roster.pitchers.filter((p) => p.pitchingRole === "SP")).toHaveLength(
    FULL_ROSTER.startingPitchers,
  );
});

it("does nothing the second time", async () => {
  const id = await oldLeagueTeam();
  await fillTeam(store, id);
  const { updatedAt, roster } = (await store.getCustomTeam(id))!;
  expect(rosterSize(roster)).toBe(26);
  expect(await fillTeam(store, id)).toBe(0);
  expect((await store.getCustomTeam(id))!.updatedAt).toBe(updatedAt);
});

it("leaves a team alone while it plays in a league", async () => {
  const id = await oldLeagueTeam();
  await db.seasons.insert({
    ...{ id: "s_1", name: "On", status: "active", createdAt: 1, preset: "mini" },
    ...{ seasonLength: "sprint", masterSeed: "m", currentGameDay: 0, rulesetVersion: 1 },
    leagues: [{ id: "lg", name: "L", teamIds: [id], dhEnabled: true }],
  });
  _resetLockCacheForTests();
  const before = await stored(id);
  await expect(fillTeam(store, id)).rejects.toBeInstanceOf(CustomTeamLockedError);
  expect(await stored(id)).toEqual(before);
});
