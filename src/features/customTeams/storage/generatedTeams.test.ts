/** Starting a season must not cost the user a team, a player or their career stats. */
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { colorsLookAlike } from "@shared/utils/teamColors";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { generateTeamId } from "@storage/generateId";
import { makePlayer } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import { _resetLockCacheForTests, makeCustomTeamStore } from "./customTeamStore";
import { CustomTeamLockedError } from "./errors";
import { saveGeneratedTeams } from "./generatedTeams";

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

const generate = (seed: string, options: Partial<Parameters<typeof generateLeagueTeams>[0]> = {}) =>
  generateLeagueTeams({
    count: 2,
    theme: "classic",
    parity: "balanced",
    masterSeed: seed,
    autogenSubSeed: "s",
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
    idFactory: { teamId: () => generateTeamId() },
    ...options,
  });

const readTeams = async () =>
  (await store.listCustomTeams({ includeArchived: true })).map(({ id, city, name, roster }) => ({
    id,
    city,
    name,
    playerIds: [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers].map((p) => p.id),
  }));

const readTeam = async (id: string) => (await readTeams()).find((team) => team.id === id)!;

const enroll = (teamIds: string[], status = "active") => {
  _resetLockCacheForTests();
  return db.seasons.insert({
    id: `s_${status}`,
    name: "S",
    status,
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "m",
    leagues: [{ id: "lg", name: "L", teamIds, dhEnabled: true }],
    currentGameDay: 0,
    rulesetVersion: 1,
  } as never);
};

beforeEach(async () => {
  _resetLockCacheForTests();
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
});

afterEach(() => db.close());

describe("saveGeneratedTeams", () => {
  it("keeps an earlier season's team with the same name and numbers the new one", async () => {
    const [oldId] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    const old = await readTeam(oldId);

    const [again, more] = [generate("two", { count: 1 }), generate("three", { count: 1 })];
    Object.assign(again[0], { city: old.city, name: old.name });
    Object.assign(more[0], { city: old.city, name: old.name.toUpperCase() });
    const [newId] = await saveGeneratedTeams(db, again);
    const [thirdId] = await saveGeneratedTeams(db, more);

    expect(await readTeam(oldId)).toEqual(old);
    expect((await readTeam(newId)).name).toBe(`${old.name} 2`);
    expect((await readTeam(thirdId)).name).toBe(`${old.name.toUpperCase()} 3`);
  });

  it("does not stop at a team of the user's own with that name", async () => {
    const [team] = generate("one", { count: 1 });
    await store.createCustomTeam({
      name: team.name,
      city: team.city,
      roster: { lineup: [makePlayer()], bench: [], pitchers: [] },
    });
    const [id] = await saveGeneratedTeams(db, [team]);
    expect((await readTeam(id)).name).toBe(`${team.name} 2`);
  });

  it("lets teams of two cities share a name, as they are shown with their city", async () => {
    const teams = generate("one");
    teams[1].name = teams[0].name;
    const ids = await saveGeneratedTeams(db, teams);
    expect((await readTeam(ids[1])).name).toBe(teams[0].name);
  });

  it("uses a numbered team again too, when creating the season is tried again", async () => {
    const [team] = generate("one", { count: 1 });
    await store.createCustomTeam({
      name: team.name,
      city: team.city,
      roster: { lineup: [makePlayer()], bench: [], pitchers: [] },
    });
    const ids = await saveGeneratedTeams(db, [team]);
    expect(await saveGeneratedTeams(db, generate("one", { count: 1 }))).toEqual(ids);
  });

  it("uses the teams of the same recipe again, so their career stats go on", async () => {
    const first = await saveGeneratedTeams(db, generate("one"));
    expect(await saveGeneratedTeams(db, generate("one"))).toEqual(first);
    expect(await readTeams()).toHaveLength(2);
  });

  it("leaves a team from an older version of the generator as it was, names included", async () => {
    const [team] = generate("one", { count: 1 });
    const { id: _id, ...input } = { ...team, autogen: { ...team.autogen, version: 1 } };
    const oldId = await store.createCustomTeam(input);
    const old = await readTeam(oldId);
    const [newId] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    expect(newId).not.toBe(oldId);
    expect(await readTeam(oldId)).toEqual(old);
  });

  it("does not put a team the user picked in the season twice", async () => {
    const [id] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    const [other] = await saveGeneratedTeams(db, generate("one", { count: 1 }), [id]);
    expect(other).not.toBe(id);
  });

  it("does not take the players of another team from the same seed", async () => {
    const [id] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    const before = await readTeam(id);
    const [other] = await saveGeneratedTeams(db, generate("one", { count: 1, parity: "random" }));
    expect(other).not.toBe(id);
    expect(await readTeam(id)).toEqual(before);
    expect((await readTeam(other)).playerIds).toHaveLength(20);
  });

  it("fills in the players when the app was closed before they were saved", async () => {
    const [id] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    await db.players.find({ selector: { teamId: id } }).remove();
    expect(await saveGeneratedTeams(db, generate("one", { count: 1 }))).toEqual([id]);
    expect((await readTeam(id)).playerIds).toHaveLength(20);
  });

  it("says so when the team is still playing in another season", async () => {
    const [id] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    await enroll([id]);
    const [locked] = generate("one", { count: 1 });
    const [other] = generate("two", { count: 1 });
    await expect(saveGeneratedTeams(db, [other, locked])).rejects.toThrow(
      /are playing in another season/,
    );
    expect(await readTeams()).toHaveLength(1);
  });
});

describe("colors of generated teams", () => {
  const colorsOf = async (ids: string[]) => {
    const teams = await store.listCustomTeams({ includeArchived: true });
    return ids.map((id) => teams.find((team) => team.id === id)!.colors);
  };

  it("saves different ones for each team, away from those of teams the user picked", async () => {
    const orange = { primary: "#e35205", secondary: "#1d1d1f" };
    const mine = await store.createCustomTeam({
      name: "Mine",
      roster: { lineup: [makePlayer()], bench: [], pitchers: [] },
      colors: orange,
    });
    const ids = await saveGeneratedTeams(db, generate("colors", { count: 7 }), [mine]);
    const worn = (await colorsOf([mine, ...ids])).map((colors) => colors!.primary);
    const alike = worn.flatMap((a, i) => worn.slice(i + 1).filter((b) => colorsLookAlike(a, b)));
    expect(worn).toHaveLength(8);
    expect(alike).toEqual([]);
  });

  it("leaves a team that is used again as it was", async () => {
    const ids = await saveGeneratedTeams(db, generate("again"));
    const before = await colorsOf(ids);
    const picked = { primary: "#e45c96", secondary: "#0b2a5b" };
    await store.updateCustomTeam(ids[0], { colors: picked });
    expect(await saveGeneratedTeams(db, generate("again"))).toEqual(ids);
    expect(await colorsOf(ids)).toEqual([picked, before[1]]);
  });
});

describe("deleting a team", () => {
  it("is refused while it plays in an active season, and allowed afterwards", async () => {
    const [id] = await saveGeneratedTeams(db, generate("one", { count: 1 }));
    const season = await enroll([id]);
    const before = await readTeam(id);

    await expect(store.deleteCustomTeam(id)).rejects.toThrow(CustomTeamLockedError);
    expect(await readTeam(id)).toEqual(before);

    await season.patch({ status: "abandoned" });
    _resetLockCacheForTests();
    await store.deleteCustomTeam(id);
    expect(await readTeams()).toEqual([]);
  });
});
