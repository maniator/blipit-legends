import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import { fillShirtNumbers } from "./fillShirtNumbers";
import { FREE_AGENT_TEAM_ID } from "./schemaV1";

const LONG_AGO = "2026-01-01T00:00:00.000Z";
const TEAM_SIZE = 25;

let db: BallgameDb;

const player = (teamId: string, i: number, extra: Partial<PlayerRecord> = {}): PlayerRecord =>
  ({
    id: `pl_${teamId}_${i}`,
    teamId,
    section: "bench",
    orderIndex: i,
    name: `Player ${i}`,
    position: "CF",
    handedness: "R",
    role: "batter",
    batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
    createdAt: LONG_AGO,
    updatedAt: LONG_AGO,
    schemaVersion: 1,
    ...extra,
  }) as PlayerRecord;

const team = (teamId: string): PlayerRecord[] =>
  Array.from({ length: TEAM_SIZE }, (_, i) => player(teamId, i));

const readAll = async (): Promise<PlayerRecord[]> =>
  (await db.players.find({ sort: [{ id: "asc" }] }).exec()).map((d) => d.toJSON() as PlayerRecord);

const numbersOf = (players: PlayerRecord[], teamId: string) =>
  players.filter((p) => p.teamId === teamId).map((p) => p.jerseyNumber);

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.close();
});

describe("fillShirtNumbers", () => {
  it("gives everybody on each team a number of their own, and changes nothing else", async () => {
    await db.players.bulkInsert([...team("ct_a"), ...team("ct_b")]);
    const before = await readAll();

    expect(await fillShirtNumbers(db.players)).toBe(2 * TEAM_SIZE);

    const after = await readAll();
    for (const id of ["ct_a", "ct_b"]) {
      const numbers = numbersOf(after, id);
      expect(numbers.every((n) => typeof n === "number" && n >= 1 && n <= 68)).toBe(true);
      expect(new Set(numbers).size).toBe(TEAM_SIZE);
    }
    expect(after.map(({ jerseyNumber: _, ...rest }) => rest)).toEqual(before);
  });

  it("has nothing left to write the second time", async () => {
    await db.players.bulkInsert(team("ct_a"));
    await fillShirtNumbers(db.players);
    const first = await readAll();
    const write = vi.spyOn(db.players.storageInstance, "bulkWrite");

    expect(await fillShirtNumbers(db.players)).toBe(0);
    expect(write).not.toHaveBeenCalled();
    expect(await readAll()).toEqual(first);
  });

  it("leaves numbers that were saved already, and gives the later of two sharing one another", async () => {
    await db.players.bulkInsert([
      player("ct_a", 1, { jerseyNumber: 0 }),
      player("ct_a", 2, { jerseyNumber: 24 }),
      player("ct_a", 3, { jerseyNumber: 24 }),
      player("ct_a", 4, { jerseyNumber: null }),
    ]);
    expect(await fillShirtNumbers(db.players)).toBe(2);
    const numbers = numbersOf(await readAll(), "ct_a");
    expect(numbers.slice(0, 2)).toEqual([0, 24]);
    expect(new Set(numbers).size).toBe(4);
  });

  it("leaves players without a team alone", async () => {
    await db.players.bulkInsert([player(FREE_AGENT_TEAM_ID, 1), player(FREE_AGENT_TEAM_ID, 2)]);
    expect(await fillShirtNumbers(db.players)).toBe(0);
  });

  it("leaves deleted players deleted, and their numbers free", async () => {
    await db.players.bulkInsert([
      player("ct_a", 1, { jerseyNumber: 24 }),
      player("ct_a", 2, { jerseyNumber: 24 }),
    ]);
    await db.players.findOne("pl_ct_a_1").remove();
    expect(await fillShirtNumbers(db.players)).toBe(0);
    expect((await readAll()).map(({ id, jerseyNumber }) => [id, jerseyNumber])).toEqual([
      ["pl_ct_a_2", 24],
    ]);
  });

  it("ends the same when it was stopped halfway", async () => {
    await db.players.bulkInsert(team("ct_a"));
    await fillShirtNumbers(db.players);
    const uninterrupted = numbersOf(await readAll(), "ct_a");
    for (const doc of await db.players.find().exec()) {
      const isWritten = doc.orderIndex % 2 === 0;
      if (!isWritten) await doc.patch({ jerseyNumber: undefined });
    }

    await fillShirtNumbers(db.players);
    expect(numbersOf(await readAll(), "ct_a")).toEqual(uninterrupted);
  });

  it("doesn't undo what another tab saves at the same moment", async () => {
    await db.players.bulkInsert(team("ct_a"));
    const storage = db.players.storageInstance;
    const bulkWrite = storage.bulkWrite.bind(storage);
    vi.spyOn(storage, "bulkWrite").mockImplementationOnce(async (...args) => {
      const doc = await db.players.findOne("pl_ct_a_3").exec();
      await doc!.patch({ position: "SS" });
      return bulkWrite(...args);
    });

    expect(await fillShirtNumbers(db.players)).toBe(TEAM_SIZE - 1);
    expect((await db.players.findOne("pl_ct_a_3").exec())!.position).toBe("SS");

    expect(await fillShirtNumbers(db.players)).toBe(1);
    const numbers = numbersOf(await readAll(), "ct_a");
    expect(new Set(numbers).size).toBe(TEAM_SIZE);
    expect((await db.players.findOne("pl_ct_a_3").exec())!.position).toBe("SS");
  });

  it("says so when nothing could be written", async () => {
    await db.players.bulkInsert(team("ct_a"));
    vi.spyOn(db.players.storageInstance, "bulkWrite").mockRejectedValueOnce(new Error("disk full"));
    await expect(fillShirtNumbers(db.players)).rejects.toThrow("disk full");
    expect(numbersOf(await readAll(), "ct_a").every((n) => n === undefined)).toBe(true);
  });
});
