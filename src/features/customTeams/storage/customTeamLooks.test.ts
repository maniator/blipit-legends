/** Every way onto a team must leave everybody with a saved look, and never change one. */
import { parseLook, type PlayerLook } from "@blipit/league";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { TeamPlayer, TeamWithRoster } from "@storage/types";
import { makePlayer } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import { exportCustomPlayer } from "./customTeamExportImport";
import { makeCustomTeamStore } from "./customTeamStore";

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
});

afterEach(async () => {
  await db.close();
});

const batter = (name: string, extra: Partial<TeamPlayer> = {}) =>
  makePlayer({ id: `pl_${name}`, name, ...extra } as Parameters<typeof makePlayer>[0]);
const create = (names: string[], name = "Home") =>
  store.createCustomTeam({ name, roster: { lineup: names.map((n) => batter(n)) } });
const lineupOf = async (id: string) => (await store.getCustomTeam(id))!.roster.lineup;
const looksOf = async (id: string): Promise<Record<string, PlayerLook | undefined>> =>
  Object.fromEntries((await lineupOf(id)).map((player) => [player.name, player.look]));

describe("looks of saved players", () => {
  it("are given to a new team, each with another face", async () => {
    const looks = Object.values(await looksOf(await create(["Ann", "Bo", "Cy"])));
    expect(looks.every(parseLook)).toBe(true);
    expect(new Set(looks.map((look) => look!.face)).size).toBe(3);
  });

  it("stay when teammates leave and join, and ratings and positions change", async () => {
    const id = await create(["Ann", "Bo", "Cy", "Di"]);
    const before = await looksOf(id);
    const batting = { contact: 10, power: 90, speed: 10, stamina: 90 };
    await store.updateCustomTeam(id, {
      roster: { lineup: [batter("Ed"), batter("Di", { position: "1B", batting }), batter("Bo")] },
    });
    const after = await looksOf(id);
    expect(after).toMatchObject({ Bo: before.Bo, Di: before.Di });
    expect([before.Bo!.face, before.Di!.face]).not.toContain(after.Ed!.face);
  });

  it("go along when a player is let go, and joins another team", async () => {
    const id = await create(["Ann", "Bo"]);
    const { Ann } = await looksOf(id);
    const [ann] = await lineupOf(id);
    await store.deleteCustomTeam(id, { cascade: false });
    const { look: _, ...withoutLook } = ann;
    const other = await create(["Cy"], "Other");
    await store.updateCustomTeam(other, {
      roster: { lineup: [batter("Cy"), withoutLook as TeamPlayer] },
    });
    expect((await looksOf(other)).Ann).toEqual(Ann);
  });

  it("are found by player, also for those who are on another team now", async () => {
    const id = await create(["Ann", "Bo"]);
    const { Ann, Bo } = await looksOf(id);
    await store.deleteCustomTeam(id, { cascade: false });
    expect(await store.listPlayerLooks(["pl_Ann", "pl_Bo", "pl_nobody"])).toEqual({
      pl_Ann: Ann,
      pl_Bo: Bo,
    });
  });

  it("go along in the file of one player", async () => {
    const id = await create(["Ann", "Bo"]);
    const [savedAnn, bo] = await lineupOf(id);
    const ann = {
      ...savedAnn,
      look: { ...savedAnn.look!, height: 190, heightForGame: true, weightKg: 92 },
    };
    await store.updateCustomTeam(id, { roster: { lineup: [ann, bo] } });
    const [persistedAnn] = await lineupOf(id);
    await store.deleteCustomTeam(id);
    const other = await create(["Cy"], "Other");
    await store.importPlayer(other, exportCustomPlayer(persistedAnn), "lineup");
    expect((await looksOf(other)).Ann).toEqual(ann.look);
  });

  it("go along in the file of a team", async () => {
    const id = await create(["Ann", "Bo"]);
    const [before, json] = [await looksOf(id), await store.exportCustomTeams([id])];
    await store.deleteCustomTeam(id);
    await store.importCustomTeams(json);
    const [team] = (await store.listCustomTeams()) as TeamWithRoster[];
    expect(await looksOf(team.id)).toEqual(before);
  });

  it("saves an edited look and carries its measurements through a team export", async () => {
    const id = await create(["Ann", "Bo"]);
    const [ann, bo] = await lineupOf(id);
    const look = { ...ann.look!, height: 190, heightForGame: true, weightKg: 92, tint: 0.75 };
    await store.updateCustomTeam(id, { roster: { lineup: [{ ...ann, look }, bo] } });
    expect((await looksOf(id)).Ann).toEqual(look);

    const json = await store.exportCustomTeams([id]);
    await store.deleteCustomTeam(id);
    await store.importCustomTeams(json);
    const [team] = (await store.listCustomTeams()) as TeamWithRoster[];
    expect((await looksOf(team.id)).Ann).toEqual(look);
  });

  it("are given to players from a file without any", async () => {
    const other = await create(["Cy"], "Other");
    await store.importPlayer(other, exportCustomPlayer(batter("Ann")), "lineup");
    const { Ann, Cy } = await looksOf(other);
    expect(parseLook(Ann)).toEqual(Ann);
    expect(Ann!.face).not.toBe(Cy!.face);
  });
});
