/**
 * Runs on the Dexie storage (over fake-indexeddb) because only IndexedDB leaves docs out of
 * an index when the indexed field is missing; the in-memory storage never hides them.
 */
import "fake-indexeddb/auto";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { _resetDbSingletonForTests, getDb } from "@storage/db";
import type { TeamRecord } from "@storage/types";

import { restoreTeamsMissingNameLowercase, withNameLowercase } from "./customTeamNameIndex";
import { CustomTeamStore } from "./customTeamStore";

const olderExport = readFileSync(
  resolve(__dirname, "../../../../e2e/fixtures/fixture-teams.json"),
  "utf8",
);

const listNames = async () => (await CustomTeamStore.listCustomTeams()).map((t) => t.name).sort();

/** Puts stored teams back in the state that imports used to leave them in. */
const hideAllTeams = async (): Promise<TeamRecord[]> => {
  const db = await getDb();
  const docs = await db.teams.find().exec();
  const hidden: TeamRecord[] = [];
  for (const doc of docs) {
    const updated = await doc.incrementalModify((data) => {
      delete (data as Partial<TeamRecord>).nameLowercase;
      return data;
    });
    hidden.push(updated.toJSON() as TeamRecord);
  }
  return hidden;
};

const reload = () => _resetDbSingletonForTests();

afterEach(async () => {
  vi.restoreAllMocks();
  const db = await getDb();
  await db.remove();
  await _resetDbSingletonForTests();
});

describe("withNameLowercase", () => {
  it("derives the field from name, replacing a stale value", () => {
    expect(withNameLowercase({ name: "New York", nameLowercase: "stale" }).nameLowercase).toBe(
      "new york",
    );
  });
});

describe("teams from an older export file", () => {
  it("stay in the list after a reload", async () => {
    expect(olderExport).not.toContain("nameLowercase");
    const { teams } = await CustomTeamStore.importCustomTeams(olderExport);
    const names = teams.map((t) => t.name).sort();
    expect(names.length).toBeGreaterThan(0);
    expect(await listNames()).toEqual(names);

    await reload();
    expect(await listNames()).toEqual(names);
  });
});

describe("teams already hidden", () => {
  it("come back on the next load with players and all other fields unchanged", async () => {
    await CustomTeamStore.importCustomTeams(olderExport);
    const before = await CustomTeamStore.listCustomTeams();
    const hidden = await hideAllTeams();
    // Same query as the list, with a limit so RxDB runs it instead of reusing cached results.
    const dbBefore = await getDb();
    const listed = await dbBefore.teams.find({ sort: [{ updatedAt: "desc" }], limit: 99 }).exec();
    expect(listed).toEqual([]);

    await reload();
    const after = await CustomTeamStore.listCustomTeams();
    const byId = (a: { id: string }, b: { id: string }) => a.id.localeCompare(b.id);
    expect(after.sort(byId)).toEqual(before.sort(byId));

    const db = await getDb();
    for (const team of hidden) {
      const stored = (await db.teams.findOne(team.id).exec())?.toJSON();
      expect(stored).toEqual({ ...team, nameLowercase: team.name.toLowerCase() });
    }
  });

  it("are kept alongside a newer team with the same name", async () => {
    const { teams } = await CustomTeamStore.importCustomTeams(olderExport);
    const original = teams[0];
    await hideAllTeams();
    // Allowed because the hidden team is also missing from the unique-name lookup.
    const newerId = await CustomTeamStore.createCustomTeam({
      name: original.name,
      roster: {
        lineup: original.roster.lineup.map((p) => ({ ...p, id: `new_${p.id}` })),
        bench: [],
        pitchers: [],
      },
    });

    await reload();
    const sameName = (await CustomTeamStore.listCustomTeams()).filter(
      (t) => t.name === original.name,
    );
    expect(sameName.map((t) => t.id).sort()).toEqual([original.id, newerId].sort());
    for (const team of sameName) {
      expect(team.roster.lineup).toHaveLength(original.roster.lineup.length);
    }
  });

  it("are found even when other indexed fields are missing", async () => {
    await CustomTeamStore.importCustomTeams(olderExport);
    const db = await getDb();
    const [doc] = await db.teams.find().exec();
    await doc.incrementalModify((data) => {
      delete (data as Partial<TeamRecord>).nameLowercase;
      delete (data as Partial<TeamRecord>).updatedAt;
      return data;
    });

    expect(await restoreTeamsMissingNameLowercase(db.teams)).toBe(1);
    await reload();
    expect(await listNames()).toContain(doc.name);
  });

  it("make the repair reject, not hang, when a write fails, and return on the next load", async () => {
    const { teams } = await CustomTeamStore.importCustomTeams(olderExport);
    await hideAllTeams();
    const db = await getDb();
    const writes = vi
      .spyOn(db.teams.storageInstance, "bulkWrite")
      .mockRejectedValue(new Error("QuotaExceededError"));
    await expect(restoreTeamsMissingNameLowercase(db.teams)).rejects.toThrow("QuotaExceededError");
    writes.mockRestore();

    await reload();
    expect(await listNames()).toEqual(teams.map((t) => t.name).sort());
  });

  it("do not bring back deleted teams, and healthy teams are not rewritten", async () => {
    const { teams } = await CustomTeamStore.importCustomTeams(olderExport);
    await hideAllTeams();
    await CustomTeamStore.deleteCustomTeam(teams[0].id);

    const db = await getDb();
    expect(await restoreTeamsMissingNameLowercase(db.teams)).toBe(teams.length - 1);
    expect(await listNames()).not.toContain(teams[0].name);
    expect(await restoreTeamsMissingNameLowercase(db.teams)).toBe(0);
  });
});
