import { type PlayerLook } from "@blipit/league";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord, TeamPlayer, UpdateCustomTeamInput } from "@storage/types";
import { createTestDb } from "@test/helpers/db";
import { installOldDemoTeams } from "@test/helpers/demoTeams";

import { demoTeamInput } from "../generation/demoRoster";
import { DEMO_TEAMS } from "../generation/demoTeams";
import { _resetLockCacheForTests, makeCustomTeamStore } from "./customTeamStore";
import { updateDemoTeams } from "./updateDemoTeams";

const [ROCKETS, LEGENDS] = DEMO_TEAMS.map(({ demoId }) => demoId);
const SHOULDER_ROOM = 0.42;

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

beforeEach(async () => {
  localStorage.clear();
  _resetLockCacheForTests();
  await openDevice();
});
afterEach(async () => {
  await db.close();
});

/** A team and its players without their times, and without the ids that may differ. */
const saved = async (teamId: string, { withIds = true } = {}) => {
  const { createdAt: _, updatedAt: __, ...team } = (await store.getCustomTeam(teamId))!;
  const strip = (players: TeamPlayer[] = []) =>
    players.map(({ id, ...player }) => (withIds ? { id, ...player } : player));
  const { lineup, bench, pitchers } = team.roster;
  return { ...team, roster: [strip(lineup), strip(bench), strip(pitchers)] };
};

const openDevice = async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
};

/** Both teams as a new device gets them today. Ask first: it leaves an empty device behind. */
const newDevice = async (options?: { withIds: boolean }) => {
  for (const def of DEMO_TEAMS)
    await store.createCustomTeam(demoTeamInput(def), { id: def.demoId });
  const teams = [await saved(ROCKETS, options), await saved(LEGENDS, options)];
  await db.close();
  await openDevice();
  return teams;
};

/** As versions with random ids saved them, each device with faces and numbers of its own. */
const withRandomIds = (player: PlayerRecord, i: number): PlayerRecord => ({
  ...player,
  id: `pl_random_${i}`,
  jerseyNumber: 1 + i,
  look: { ...player.look!, face: "male-adult-20", bulk: SHOULDER_ROOM },
});

const playSeason = (teamIds: string[], status = "active") =>
  db.seasons.insert({
    id: "season_1",
    status,
    leagues: [{ id: "al", name: "AL", teamIds, dhEnabled: true }],
  } as never);

describe("a device with the demo teams of 1.4", () => {
  it("gets the very teams that a new device gets", async () => {
    const today = await newDevice();
    await installOldDemoTeams(db);
    expect(await updateDemoTeams(store)).toBe(true);
    expect([await saved(ROCKETS), await saved(LEGENDS)]).toEqual(today);
  });

  it("gets the same players also where their ids were random, and keeps those ids", async () => {
    const options = { withIds: false };
    const today = await newDevice(options);
    await installOldDemoTeams(db, withRandomIds);
    const ids = (await db.players.find().exec()).map(({ id }) => id);
    await updateDemoTeams(store);
    expect([await saved(ROCKETS, options), await saved(LEGENDS, options)]).toEqual(today);
    expect((await db.players.findByIds(ids).exec()).size).toBe(ids.length);
  });

  it("is done after one launch, and changes nothing on later ones", async () => {
    await installOldDemoTeams(db);
    await updateDemoTeams(store);
    const before = await db.teams.findOne(ROCKETS).exec();
    localStorage.clear();
    expect(await updateDemoTeams(store)).toBe(false);
    expect((await db.teams.findOne(ROCKETS).exec())!.toJSON()).toEqual(before!.toJSON());
  });
});

describe("a demo team that the player made their own", () => {
  type Change = (roster: { lineup: TeamPlayer[]; bench?: TeamPlayer[] }) => UpdateCustomTeamInput;
  const withFirst = (change: (player: TeamPlayer) => TeamPlayer): Change =>
    function changeFirst({ lineup: [first, ...others] }) {
      return { roster: { lineup: [change(first), ...others] } };
    };
  const CHANGES: [string, Change][] = [
    ["name", () => ({ name: "Rockettes" })],
    ["colors", () => ({ colors: { primary: "#e35205", secondary: "#1d1d1f" } })],
    ["mascot", () => ({ logo: { mascot: "fox" } })],
    ["jersey", () => ({ jersey: { front: "bigMascot" } })],
    ["bench", ({ bench = [] }) => ({ roster: { bench: bench.slice(1) } })],
    [
      "batting order",
      ({ lineup: [a, b, ...others] }) => ({ roster: { lineup: [b, a, ...others] } }),
    ],
    ["shirt number", withFirst((player) => ({ ...player, jerseyNumber: 99 }))],
    ["player's name", withFirst((player) => ({ ...player, name: "Somebody Else" }))],
    [
      "player's face",
      withFirst((player) => ({ ...player, look: { ...player.look, tint: 0.5 } as PlayerLook })),
    ],
    // Saved without a change. Better one team too many left alone than one too few.
    ["nothing", ({ lineup }) => ({ roster: { lineup } })],
  ];

  it.each(CHANGES)("stays as it is after a change of its %s", async (_, change) => {
    await installOldDemoTeams(db);
    const { roster } = (await store.getCustomTeam(ROCKETS))!;
    await new Promise((resolve) => setTimeout(resolve, 2));
    await store.updateCustomTeam(ROCKETS, change(roster));
    const before = await store.getCustomTeam(ROCKETS);
    await updateDemoTeams(store);
    expect(await store.getCustomTeam(ROCKETS)).toEqual(before);
    expect((await store.getCustomTeam(LEGENDS))!.roster.pitchers).toHaveLength(13);
  });

  it("stays deleted, and stays archived", async () => {
    await installOldDemoTeams(db);
    await store.deleteCustomTeam(ROCKETS);
    const legends = await db.teams.findOne(LEGENDS).exec();
    await legends!.patch({ metadata: { archived: true } });
    expect(await updateDemoTeams(store)).toBe(false);
    expect(await store.getCustomTeam(ROCKETS)).toBeNull();
    expect((await store.getCustomTeam(LEGENDS))!.roster.pitchers).toHaveLength(4);
  });

  it("stays as it is when only a player's record shows a change", async () => {
    await installOldDemoTeams(db);
    const player = await db.players.findOne(`${ROCKETS}_lineup0`).exec();
    await player!.patch({ name: "Somebody Else" });
    await updateDemoTeams(store);
    expect((await store.getCustomTeam(ROCKETS))!.roster.pitchers).toHaveLength(4);
  });
});

describe("a demo team in a league", () => {
  it("keeps its players until the season is over, and gets the others at the next launch", async () => {
    await installOldDemoTeams(db);
    const season = await playSeason([ROCKETS]);
    expect(await updateDemoTeams(store)).toBe(true);
    expect((await store.getCustomTeam(ROCKETS))!.roster.pitchers).toHaveLength(4);
    expect((await store.getCustomTeam(LEGENDS))!.roster.pitchers).toHaveLength(13);

    await season.patch({ status: "complete" });
    _resetLockCacheForTests();
    expect(await updateDemoTeams(store)).toBe(true);
    expect((await store.getCustomTeam(ROCKETS))!.roster.pitchers).toHaveLength(13);
  });
});
