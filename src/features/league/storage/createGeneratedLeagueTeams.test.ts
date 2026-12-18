import "fake-indexeddb/auto";

import { makeCustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import {
  createGeneratedLeagueTeams,
  disambiguateGeneratedLeagueTeams,
} from "./createGeneratedLeagueTeams";

function generateTeams() {
  return generateLeagueTeams({
    count: 2,
    theme: "classic",
    parity: "balanced",
    masterSeed: "generated-league",
    autogenSubSeed: "autogen",
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  });
}

let db: BallgameDb;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});

afterEach(async () => {
  await db.close();
});

describe("disambiguateGeneratedLeagueTeams", () => {
  it("preserves every generated field when there are no collisions", () => {
    const generated = generateTeams();
    expect(disambiguateGeneratedLeagueTeams(generated, { names: [], playerIds: [] })).toEqual(
      generated,
    );
  });

  it("reserves original batch names and player IDs before suffixing collisions", () => {
    const generated = generateTeams();
    const [first, second] = generated;
    const firstPlayer = first.roster.lineup[0];
    second.name = `${first.name} 2`;
    second.roster.bench![0].id = `${firstPlayer.id}_2`;
    const existing = {
      names: [first.name.toUpperCase(), `${first.name} 3`],
      playerIds: [firstPlayer.id, `${firstPlayer.id}_3`],
    };
    const result = disambiguateGeneratedLeagueTeams(generated, existing);
    expect(result[0].name).toBe(`${first.name} 4`);
    expect(result[0].nickname).toBe(result[0].name);
    expect(result[0].slug).toBe(`${first.slug}-4`);
    expect(result[0].roster.lineup[0]).toEqual({ ...firstPlayer, id: `${firstPlayer.id}_4` });
    expect(result[1]).toEqual(second);
    expect(disambiguateGeneratedLeagueTeams(generated, existing)).toEqual(result);
  });
});

describe("createGeneratedLeagueTeams", () => {
  it("keeps an existing selected autogen team and its roster when generating mixed-mode fill-ins", async () => {
    const generated = generateTeams();
    const ctStore = makeCustomTeamStore(() => Promise.resolve(db));
    const selectedId = await ctStore.createCustomTeam(generated[0]);
    const before = await ctStore.getCustomTeam(selectedId);

    const ids = await createGeneratedLeagueTeams(db, generated);

    expect(await ctStore.getCustomTeam(selectedId)).toEqual(before);
    expect(await ctStore.getCustomTeam(ids[0])).toMatchObject({ name: `${generated[0].name} 2` });
    expect(await ctStore.getCustomTeam(ids[1])).toMatchObject({ name: generated[1].name });
    expect(await db.players.count().exec()).toBe(60);
  });

  it("removes only teams from an incomplete batch if a later insert fails", async () => {
    const generated = generateTeams();
    const ctStore = makeCustomTeamStore(() => Promise.resolve(db));
    const oldId = await ctStore.createCustomTeam(generated[0]);
    const before = await ctStore.getCustomTeam(oldId);
    const invalid = { ...generated[1], roster: { ...generated[1].roster, lineup: [] } };

    await expect(createGeneratedLeagueTeams(db, [generated[0], invalid])).rejects.toThrow(
      "roster.lineup",
    );
    expect(await db.teams.count().exec()).toBe(1);
    expect(await db.players.count().exec()).toBe(20);
    expect(await ctStore.getCustomTeam(oldId)).toEqual(before);
    // The same generated identities can be retried without leaving duplicates.
    await expect(createGeneratedLeagueTeams(db, generated)).resolves.toEqual(
      generated.map(({ id }) => id),
    );
    expect(await db.teams.count().exec()).toBe(3);
    expect(await db.players.count().exec()).toBe(60);
  });

  it("does not overwrite any existing player on a late ID collision", async () => {
    const generated = generateTeams();
    const ctStore = makeCustomTeamStore(() => Promise.resolve(db));
    const oldId = await ctStore.createCustomTeam(generated[0]);
    const before = await ctStore.getCustomTeam(oldId);
    // A late collision can arise if another tab wrote a player after the
    // batch preflight. Exercise the final insert-only store guard directly.
    const input = {
      ...generated[1],
      roster: {
        ...generated[1].roster,
        lineup: [generated[0].roster.lineup[0], ...generated[1].roster.lineup.slice(1)],
      },
    };
    await expect(
      ctStore.createCustomTeam(input, { id: input.id, insertOnly: true }),
    ).rejects.toThrow("Could not insert all players");
    expect(await ctStore.getCustomTeam(oldId)).toEqual(before);
    expect(await db.teams.count().exec()).toBe(1);
    expect(await db.players.count().exec()).toBe(20);
  });
});
