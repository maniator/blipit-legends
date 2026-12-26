/** Filling a team must not change anybody who is on it. */
import { FULL_ROSTER, generateLeagueTeams, rosterSize } from "@blipit/league";
import { demoRoster } from "@feat/customTeams/generation/demoRoster";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { makePlayer } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";
import { installOldDemoTeams } from "@test/helpers/demoTeams";

import { _resetLockCacheForTests, makeCustomTeamStore } from "./customTeamStore";
import { CustomTeamLockedError } from "./errors";
import { fillTeam } from "./fillTeam";

const LEGENDS = DEMO_TEAMS.find(({ demoId }) => demoId === "ct_demo_lak")!;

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

/** A demo team of version 1.4 that got another name, so it isn't brought up to date by itself. */
const oldDemoTeam = async () => {
  await installOldDemoTeams(db);
  await new Promise((resolve) => setTimeout(resolve, 2));
  await store.updateCustomTeam(LEGENDS.demoId, { name: "Lions" });
  return LEGENDS.demoId;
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

it("gives a changed demo team the pitchers that everybody's has", async () => {
  const id = await oldDemoTeam();
  await fillTeam(store, id);
  const shipped = new Map(demoRoster(LEGENDS).pitchers.map((player) => [player.id, player]));
  const { bench, pitchers } = (await store.getCustomTeam(id))!.roster;
  // The Legends had four substitutes and no second catcher, so one reliever has no place.
  expect(bench!.map(({ position }) => position)).toEqual(["3B", "1B", "LF", "SS", "C"]);
  const joined = pitchers.slice(4);
  expect(joined).toHaveLength(8);
  for (const { id: pitcherId, look, jerseyNumber, pitching, name } of joined)
    expect(shipped.get(pitcherId)).toMatchObject({ look, jerseyNumber, pitching, name });
});

it("leaves a demo pitcher on the team he went to", async () => {
  const id = await oldDemoTeam();
  const { pitchers } = demoRoster(LEGENDS);
  const pitcher = pitchers[4];
  const lineup = [makePlayer({ id: "pl_otter", name: "Ann Otter" })];
  const other = await store.createCustomTeam({
    name: "Otters",
    roster: { lineup, pitchers: [pitcher] },
  });
  await fillTeam(store, id);
  expect((await store.getCustomTeam(other))!.roster.pitchers).toHaveLength(1);
  const { roster } = (await store.getCustomTeam(id))!;
  expect(rosterSize(roster)).toBe(26);
  expect(roster.pitchers.map((player) => player.id)).not.toContain(pitcher.id);
});

it("makes a demo team that nobody changed the one of today", async () => {
  await installOldDemoTeams(db);
  expect(await fillTeam(store, LEGENDS.demoId)).toBe(9);
  const { roster, colors } = (await store.getCustomTeam(LEGENDS.demoId))!;
  expect(colors).toEqual(LEGENDS.colors);
  expect(roster.bench![0]).toMatchObject({ name: "Mike Garcia", position: "C" });
  expect(roster.pitchers).toHaveLength(13);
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
