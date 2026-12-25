import "fake-indexeddb/auto";

import { autoTeamColors } from "@shared/utils/teamColors";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { CreateCustomTeamInput, TeamColors } from "@storage/types";
import { makePlayer, makeTeam } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import { makeCustomTeamStore } from "./customTeamStore";
import { exportCustomTeams } from "./customTeamTeamBundle";
import { CustomTeamLockedError } from "./errors";

const COLORS = { primary: "#4b2a7b", secondary: "#ffd700" };

const input = (colors?: TeamColors): CreateCustomTeamInput => ({
  name: "Comets",
  roster: { lineup: [makePlayer()] },
  ...(colors && { colors }),
});

let db: BallgameDb;
let store: ReturnType<typeof makeCustomTeamStore>;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  store = makeCustomTeamStore(() => Promise.resolve(db));
});

afterEach(async () => {
  await db.close();
});

const lockInSeason = (teamId: string) =>
  db.seasons.insert({
    id: "s_colors",
    name: "Active Season",
    status: "active",
    createdAt: 0,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "ms_test",
    leagues: [{ id: "lg_test", name: "Test League", teamIds: [teamId], dhEnabled: false }],
    currentGameDay: 0,
    rulesetVersion: 1,
  });

describe("team colors in the store", () => {
  it("saves colors with a new team", async () => {
    const id = await store.createCustomTeam(input(COLORS));
    expect((await store.getCustomTeam(id))?.colors).toEqual(COLORS);
  });

  it("leaves colors out when none were picked", async () => {
    const id = await store.createCustomTeam(input());
    expect((await store.getCustomTeam(id))?.colors).toBeUndefined();
  });

  it("changes colors without touching the roster", async () => {
    const id = await store.createCustomTeam(input());
    const before = await store.getCustomTeam(id);
    await store.updateCustomTeam(id, { colors: COLORS });
    const after = await store.getCustomTeam(id);
    expect(after?.colors).toEqual(COLORS);
    expect(after?.roster).toEqual(before?.roster);
    expect(after?.fingerprint).toBe(before?.fingerprint);
  });

  it("rejects something that isn't a color", async () => {
    await expect(
      store.createCustomTeam(input({ primary: "red", secondary: "#ffffff" })),
    ).rejects.toThrow("Team colors");
  });

  it("lets a team in an active season change its colors but nothing else", async () => {
    const id = await store.createCustomTeam(input());
    await lockInSeason(id);
    await store.updateCustomTeam(id, { colors: COLORS });
    expect((await store.getCustomTeam(id))?.colors).toEqual(COLORS);
    await expect(store.updateCustomTeam(id, { colors: COLORS, city: "Reno" })).rejects.toThrow(
      CustomTeamLockedError,
    );
    for (const empty of [{}, { colors: undefined }])
      await expect(store.updateCustomTeam(id, empty)).rejects.toThrow(CustomTeamLockedError);
  });
});

describe("team colors in exported files", () => {
  it("survive an export and import", async () => {
    await store.importCustomTeams(exportCustomTeams([makeTeam({ id: "ct_in", colors: COLORS })]));
    expect((await store.getCustomTeam("ct_in"))?.colors).toEqual(COLORS);
  });

  it("are ignored when they can't be read", async () => {
    const colors = { primary: "url(x)", secondary: "#ffffff" };
    await store.importCustomTeams(exportCustomTeams([makeTeam({ id: "ct_in", colors })]));
    const team = await store.getCustomTeam("ct_in");
    expect(team?.id).toBe("ct_in");
    expect(team?.colors).toBeUndefined();
  });

  it("stay the same when an imported team needs a new id", async () => {
    await store.createCustomTeam(input(), { id: "ct_in" });
    const result = await store.importCustomTeams(
      exportCustomTeams([makeTeam({ id: "ct_in", name: "Rockets" })]),
      { allowDuplicatePlayers: true },
    );
    expect(result.teams[0].id).not.toBe("ct_in");
    expect((await store.getCustomTeam(result.teams[0].id))?.colors).toEqual(
      autoTeamColors("ct_in"),
    );
  });
});

describe("picked mascots", () => {
  const FOX = { mascot: "fox" };

  it("are saved with a new team", async () => {
    const id = await store.createCustomTeam({ ...input(), logo: FOX });
    expect((await store.getCustomTeam(id))?.logo).toEqual(FOX);
  });

  it("can change during a season, alone or with the colors, and go back to the name's", async () => {
    const id = await store.createCustomTeam(input());
    await lockInSeason(id);
    await store.updateCustomTeam(id, { logo: FOX });
    expect((await store.getCustomTeam(id))?.logo).toEqual(FOX);
    await store.updateCustomTeam(id, { colors: COLORS, logo: null });
    const team = await store.getCustomTeam(id);
    expect(team?.logo).toBeUndefined();
    expect(team?.colors).toEqual(COLORS);
    await expect(store.updateCustomTeam(id, { logo: FOX, city: "Reno" })).rejects.toThrow(
      CustomTeamLockedError,
    );
  });

  it("can be taken off the uniforms during a season", async () => {
    const id = await store.createCustomTeam(input());
    await lockInSeason(id);
    await store.updateCustomTeam(id, { logo: { hiddenOnUniforms: true } });
    expect((await store.getCustomTeam(id))?.logo).toEqual({ hiddenOnUniforms: true });
  });

  it("survive an export and import, and bad ones are ignored", async () => {
    const bad = { mascot: "<svg onload=x>" };
    await store.importCustomTeams(
      exportCustomTeams([
        makeTeam({ id: "ct_in", logo: { ...FOX, hiddenOnUniforms: true } }),
        makeTeam({ id: "ct_bad", name: "Rockets", logo: bad }),
      ]),
      { allowDuplicatePlayers: true },
    );
    expect((await store.getCustomTeam("ct_in"))?.logo).toEqual({
      ...FOX,
      hiddenOnUniforms: true,
    });
    const team = await store.getCustomTeam("ct_bad");
    expect(team?.name).toBe("Rockets");
    expect(team?.logo).toBeUndefined();
  });
});

describe("picked jerseys", () => {
  const JERSEY = { front: "smallMascot", stripes: "pinstripes" } as const;

  it("are saved with a new team", async () => {
    const id = await store.createCustomTeam({ ...input(), jersey: JERSEY });
    expect((await store.getCustomTeam(id))?.jersey).toEqual(JERSEY);
  });

  it("can change during a season, and go back to the automatic one", async () => {
    const id = await store.createCustomTeam(input());
    await lockInSeason(id);
    await store.updateCustomTeam(id, { jersey: JERSEY });
    expect((await store.getCustomTeam(id))?.jersey).toEqual(JERSEY);
    await store.updateCustomTeam(id, { jersey: null });
    expect((await store.getCustomTeam(id))?.jersey).toBeUndefined();
  });

  it("survive an export and import, and bad ones are ignored", async () => {
    const bad = { front: "<svg onload=x>", stripes: "none" } as unknown as typeof JERSEY;
    await store.importCustomTeams(
      exportCustomTeams([
        makeTeam({ id: "ct_in", jersey: JERSEY }),
        makeTeam({ id: "ct_bad", name: "Rockets", jersey: bad }),
      ]),
      { allowDuplicatePlayers: true },
    );
    expect((await store.getCustomTeam("ct_in"))?.jersey).toEqual(JERSEY);
    expect((await store.getCustomTeam("ct_bad"))?.jersey).toEqual({ stripes: "none" });
  });
});
