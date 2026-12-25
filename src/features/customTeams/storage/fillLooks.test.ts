import { FIRST_FACES, parseLook, type PlayerLook } from "@blipit/league";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import { fillLooks } from "./fillLooks";
import { FREE_AGENT_TEAM_ID } from "./schemaV1";

const LONG_AGO = "2026-01-01T00:00:00.000Z";
const TEAM_SIZE = 20;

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

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.close();
});

describe("fillLooks", () => {
  it("gives everybody a look, teammates different faces, and changes nothing else", async () => {
    await db.players.bulkInsert([...team("ct_a"), ...team("ct_b")]);
    const before = await readAll();
    expect(await fillLooks(db.players)).toBe(2 * TEAM_SIZE);

    const after = await readAll();
    expect(after.every(({ look }) => parseLook(look))).toBe(true);
    for (const id of ["ct_a", "ct_b"]) {
      const faces = after.filter(({ teamId }) => teamId === id).map(({ look }) => look!.face);
      expect(new Set(faces).size).toBe(TEAM_SIZE);
    }
    expect(after.map(({ look: _, ...rest }) => rest)).toEqual(before);
  });

  it("gives players from before looks were saved none of the faces that were added since", async () => {
    await db.players.bulkInsert(["ct_a", "ct_b", "ct_c", "ct_d"].flatMap(team));
    await fillLooks(db.players);
    const first = FIRST_FACES.map(({ face }) => face);
    expect((await readAll()).filter(({ look }) => !first.includes(look!.face))).toEqual([]);
  });

  it("has nothing left to write the second time", async () => {
    await db.players.bulkInsert(team("ct_a"));
    await fillLooks(db.players);
    const first = await readAll();
    const write = vi.spyOn(db.players.storageInstance, "bulkWrite");
    expect(await fillLooks(db.players)).toBe(0);
    expect(write).not.toHaveBeenCalled();
    expect(await readAll()).toEqual(first);
  });

  it("replaces only looks that can't be read", async () => {
    await db.players.bulkInsert(team("ct_a"));
    await fillLooks(db.players);
    const before = await readAll();
    const [broken] = before;
    const look = { face: "nobody" } as unknown as PlayerLook;
    await db.players.findOne(broken.id).patch({ look });
    expect(await fillLooks(db.players)).toBe(1);
    const looksOf = (players: PlayerRecord[]) => players.map((p) => p.look);
    expect(looksOf(await readAll())).toEqual(looksOf(before));
  });

  it("gives players without a team a look too, and leaves deleted ones deleted", async () => {
    await db.players.bulkInsert([player(FREE_AGENT_TEAM_ID, 1), player("ct_a", 2)]);
    await db.players.findOne("pl_ct_a_2").remove();
    expect(await fillLooks(db.players)).toBe(1);
    expect(await readAll()).toHaveLength(1);
  });

  it("leaves a player whom another tab writes to for the next load", async () => {
    await db.players.bulkInsert(team("ct_a"));
    const { storageInstance } = db.players;
    const write = storageInstance.bulkWrite.bind(storageInstance);
    vi.spyOn(storageInstance, "bulkWrite").mockImplementationOnce(async (rows, context) => {
      await db.players.findOne("pl_ct_a_0").patch({ name: "Renamed" });
      return write(rows, context);
    });
    expect(await fillLooks(db.players)).toBe(TEAM_SIZE - 1);
    expect(await fillLooks(db.players)).toBe(1);
    expect((await readAll())[0]).toMatchObject({ name: "Renamed" });
  });

  it("reports a write that fails", async () => {
    await db.players.bulkInsert(team("ct_a"));
    vi.spyOn(db.players.storageInstance, "bulkWrite").mockResolvedValueOnce({
      error: [{ status: 510 }],
    } as never);
    await expect(fillLooks(db.players)).rejects.toThrow("510");
  });
});
