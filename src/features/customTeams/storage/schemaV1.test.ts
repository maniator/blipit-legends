/**
 * Schema upgrade-path test for the `teams` collection: v0 → v1.
 *
 * Opens a DB with the v0 schema (no activeLeagueIds / autogen fields),
 * inserts a legacy-shaped doc, then reopens with the v1 schema and
 * migration strategy, and asserts all original fields survive.
 */
import "fake-indexeddb/auto";

import type { RxJsonSchema } from "rxdb";
import { createRxDatabase } from "rxdb";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { PlayerRecord, TeamRecord } from "./types";

// ── v0 schema (no activeLeagueIds / autogen) ─────────────────────────────────
const teamsSchemaV0: RxJsonSchema<
  Omit<TeamRecord, "activeLeagueIds" | "autogen" | "colors" | "logo" | "jersey">
> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: {
    id: { type: "string", maxLength: 128 },
    schemaVersion: { type: "number", minimum: 0, maximum: 999, multipleOf: 1 },
    createdAt: { type: "string", maxLength: 32 },
    updatedAt: { type: "string", maxLength: 32 },
    name: { type: "string", maxLength: 256 },
    nameLowercase: { type: "string", maxLength: 256 },
    abbreviation: { type: "string", maxLength: 8 },
    nickname: { type: "string", maxLength: 256 },
    city: { type: "string", maxLength: 256 },
    slug: { type: "string", maxLength: 256 },
    metadata: { type: "object", additionalProperties: true },
    statsProfile: { type: "string", maxLength: 64 },
    fingerprint: { type: "string", maxLength: 16 },
  },
  required: ["id", "schemaVersion", "createdAt", "updatedAt", "name", "nameLowercase", "metadata"],
  indexes: ["updatedAt", "nameLowercase"],
};

// ── v1 schema (with activeLeagueIds + autogen, migration strategy) ───────────
import { playersV1CollectionConfig, teamsV1CollectionConfig } from "./schemaV1";

const DB_NAME_BASE = "test_teams_migration";

it("migrates existing players without inventing a throwing hand", async () => {
  const { schema, migrationStrategies } = playersV1CollectionConfig;
  const { throwingHand: _throwingHand, ...properties } = schema.properties;
  const oldSchema = { ...schema, version: 1, properties } as RxJsonSchema<PlayerRecord>;
  const { 2: _toV2, ...oldStrategies } = migrationStrategies;
  const storage = getRxStorageMemory();
  const name = "test_players_throwing_hand_migration";
  const player = {
    id: "legacy-player",
    teamId: "legacy-team",
    section: "lineup" as const,
    orderIndex: 0,
    name: "Old Player",
    role: "batter" as const,
    position: "1B",
    handedness: "L" as const,
    batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
    createdAt: "2024-01-15T10:00:00.000Z",
    updatedAt: "2024-01-15T10:00:00.000Z",
    schemaVersion: 1,
  };
  const before = await createRxDatabase({ name, storage, multiInstance: false });
  await before.addCollections({
    players: { schema: oldSchema, migrationStrategies: oldStrategies },
  });
  await before.players.insert(player);
  await before.close();

  const after = await createRxDatabase({ name, storage, multiInstance: false });
  await after.addCollections({ players: playersV1CollectionConfig });
  const migrated = (await after.players.findOne(player.id).exec())!;
  expect(migrated.toJSON()).toEqual(player);
  await migrated.patch({ throwingHand: "L" });
  expect((await after.players.findOne(player.id).exec())!.toJSON()).toMatchObject({
    handedness: "L",
    throwingHand: "L",
  });
  await after.close();
});

describe("teams schema migration: v0 → v1", () => {
  it("all original v0 fields survive after migration to v1", async () => {
    const storage = getRxStorageMemory();
    const dbName = `${DB_NAME_BASE}_${Math.random().toString(36).slice(2, 10)}`;

    // ── Phase 1: create DB with v0 schema and insert a legacy doc ──────────
    const dbV0 = await createRxDatabase({
      name: dbName,
      storage,
      multiInstance: false,
    });
    await dbV0.addCollections({ teams: { schema: teamsSchemaV0 } });

    const legacyDoc = {
      id: "ct_legacy001",
      schemaVersion: 0,
      createdAt: "2024-01-15T10:00:00.000Z",
      updatedAt: "2024-01-15T10:00:00.000Z",
      name: "Legacy Team",
      nameLowercase: "legacy team",
      abbreviation: "LEG",
      nickname: "Legends",
      city: "Springfield",
      metadata: { notes: "old team" },
    };
    await dbV0.teams.insert(legacyDoc);
    await dbV0.close();

    // ── Phase 2: reopen with v1 schema + migration strategy ────────────────
    const dbV1 = await createRxDatabase({
      name: dbName,
      storage,
      multiInstance: false,
    });
    await dbV1.addCollections({ teams: teamsV1CollectionConfig });

    const migrated = await dbV1.teams.findOne("ct_legacy001").exec();
    expect(migrated).not.toBeNull();

    const doc = migrated!.toJSON() as unknown as TeamRecord;

    // All original fields must survive.
    expect(doc.id).toBe("ct_legacy001");
    expect(doc.schemaVersion).toBe(0);
    expect(doc.createdAt).toBe("2024-01-15T10:00:00.000Z");
    expect(doc.updatedAt).toBe("2024-01-15T10:00:00.000Z");
    expect(doc.name).toBe("Legacy Team");
    expect(doc.nameLowercase).toBe("legacy team");
    expect(doc.abbreviation).toBe("LEG");
    expect(doc.nickname).toBe("Legends");
    expect(doc.city).toBe("Springfield");
    expect(doc.metadata).toEqual({ notes: "old team" });

    // New optional fields are absent (undefined) — not injected by migration.
    expect(doc.activeLeagueIds).toBeUndefined();
    expect(doc.autogen).toBeUndefined();

    await dbV1.close();
  });

  it("v1 docs can store activeLeagueIds and autogen", async () => {
    const storage = getRxStorageMemory();
    const dbName = `${DB_NAME_BASE}_new_${Math.random().toString(36).slice(2, 10)}`;

    const db = await createRxDatabase({
      name: dbName,
      storage,
      multiInstance: false,
    });
    await db.addCollections({ teams: teamsV1CollectionConfig });

    await db.teams.insert({
      id: "ct_new001",
      schemaVersion: 1,
      createdAt: "2024-06-01T00:00:00.000Z",
      updatedAt: "2024-06-01T00:00:00.000Z",
      name: "New Team",
      nameLowercase: "new team",
      metadata: {},
      activeLeagueIds: ["league_abc", "league_def"],
      autogen: { version: 1, theme: "powerhouse", parity: "mixed", baseSeed: "seed123" },
    });

    const doc = (await db.teams.findOne("ct_new001").exec())!.toJSON() as unknown as TeamRecord;
    expect(doc.activeLeagueIds).toEqual(["league_abc", "league_def"]);
    expect(doc.autogen).toEqual({
      version: 1,
      theme: "powerhouse",
      parity: "mixed",
      baseSeed: "seed123",
    });

    await db.close();
  });
  it("migrates legacy autogen paritySeed marker to parity/baseSeed", async () => {
    const storage = getRxStorageMemory();
    const dbName = `${DB_NAME_BASE}_autogen_${Math.random().toString(36).slice(2, 10)}`;

    const oldV1Schema: RxJsonSchema<Record<string, unknown>> = {
      version: 1,
      primaryKey: "id",
      type: "object",
      properties: {
        id: { type: "string", maxLength: 128 },
        schemaVersion: { type: "number" },
        createdAt: { type: "string", maxLength: 32 },
        updatedAt: { type: "string", maxLength: 32 },
        name: { type: "string", maxLength: 256 },
        nameLowercase: { type: "string", maxLength: 256 },
        metadata: { type: "object", additionalProperties: true },
        autogen: {
          type: ["object", "null"],
          properties: {
            version: { type: "number" },
            theme: { type: "string" },
            paritySeed: { type: "string" },
          },
        },
      },
      required: [
        "id",
        "schemaVersion",
        "createdAt",
        "updatedAt",
        "name",
        "nameLowercase",
        "metadata",
      ],
      indexes: ["updatedAt", "nameLowercase"],
    };

    const dbV1 = await createRxDatabase({ name: dbName, storage, multiInstance: false });
    await dbV1.addCollections({ teams: { schema: oldV1Schema } });
    await dbV1.teams.insert({
      id: "ct_old_autogen",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      name: "Old Auto",
      nameLowercase: "old auto",
      metadata: {},
      autogen: { version: 1, theme: "classic", paritySeed: "old-seed" },
    });
    await dbV1.close();

    const dbV2 = await createRxDatabase({ name: dbName, storage, multiInstance: false });
    await dbV2.addCollections({ teams: teamsV1CollectionConfig });
    const doc = (await dbV2.teams
      .findOne("ct_old_autogen")
      .exec())!.toJSON() as unknown as TeamRecord;
    expect(doc.autogen).toEqual({
      version: 1,
      theme: "classic",
      parity: "mixed",
      baseSeed: "old-seed",
    });
    await dbV2.close();
  });

  it("keeps v2 teams as they are, without colors, and then accepts colors", async () => {
    const { colors: _, ...v2Properties } = teamsV1CollectionConfig.schema.properties;
    const v2Schema = {
      ...teamsV1CollectionConfig.schema,
      version: 2,
      properties: v2Properties,
    } as unknown as RxJsonSchema<TeamRecord>;
    const { 3: _toV3, 4: _toV4, ...v2Strategies } = teamsV1CollectionConfig.migrationStrategies;
    const name = `${DB_NAME_BASE}_colors`;
    const storage = getRxStorageMemory();
    const team = {
      id: "ct_before_colors",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      name: "Older",
      nameLowercase: "older",
      metadata: {},
    };

    const before = await createRxDatabase({ name, storage, multiInstance: false });
    await before.addCollections({
      teams: { schema: v2Schema, migrationStrategies: v2Strategies },
    });
    await before.teams.insert(team);
    await before.close();

    const after = await createRxDatabase({ name, storage, multiInstance: false });
    await after.addCollections({ teams: teamsV1CollectionConfig });
    const doc = (await after.teams.findOne(team.id).exec())!;
    expect(doc.toJSON()).toEqual(team);
    const colors = { primary: "#0b2a5b", secondary: "#c8102e" };
    await doc.patch({ colors });
    expect((await after.teams.findOne(team.id).exec())!.toJSON().colors).toEqual(colors);
    await after.close();
  });

  it("keeps v3 teams as they are, without a logo, and then accepts one", async () => {
    const { logo: _, ...v3Properties } = teamsV1CollectionConfig.schema.properties;
    const v3Schema = {
      ...teamsV1CollectionConfig.schema,
      version: 3,
      properties: v3Properties,
    } as unknown as RxJsonSchema<TeamRecord>;
    const { 4: _toV4, 5: _toV5, ...v3Strategies } = teamsV1CollectionConfig.migrationStrategies;
    const name = `${DB_NAME_BASE}_logo`;
    const storage = getRxStorageMemory();
    const team = {
      id: "ct_before_logos",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      name: "Older",
      nameLowercase: "older",
      colors: { primary: "#0b2a5b", secondary: "#c8102e" },
      metadata: {},
    };

    const before = await createRxDatabase({ name, storage, multiInstance: false });
    await before.addCollections({
      teams: { schema: v3Schema, migrationStrategies: v3Strategies },
    });
    await before.teams.insert(team);
    await before.close();

    const after = await createRxDatabase({ name, storage, multiInstance: false });
    await after.addCollections({ teams: teamsV1CollectionConfig });
    const doc = (await after.teams.findOne(team.id).exec())!;
    expect(doc.toJSON()).toEqual(team);
    await doc.patch({ logo: { mascot: "fox" } });
    expect((await after.teams.findOne(team.id).exec())!.toJSON().logo).toEqual({ mascot: "fox" });
    await after.close();
  });

  it("keeps the picked mascot of v4 teams, and then hides it on uniforms", async () => {
    const { schema, migrationStrategies } = teamsV1CollectionConfig;
    const v4Schema = {
      ...schema,
      version: 4,
      properties: {
        ...schema.properties,
        logo: { type: "object", properties: { mascot: { type: "string", maxLength: 32 } } },
      },
    } as unknown as RxJsonSchema<TeamRecord>;
    const { 5: _toV5, ...v4Strategies } = migrationStrategies;
    const name = `${DB_NAME_BASE}_uniforms`;
    const storage = getRxStorageMemory();
    const team = {
      id: "ct_with_mascot",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      name: "Older",
      nameLowercase: "older",
      logo: { mascot: "fox" },
      metadata: {},
    };

    const before = await createRxDatabase({ name, storage, multiInstance: false });
    await before.addCollections({
      teams: { schema: v4Schema, migrationStrategies: v4Strategies },
    });
    await before.teams.insert(team);
    await before.close();

    const after = await createRxDatabase({ name, storage, multiInstance: false });
    await after.addCollections({ teams: teamsV1CollectionConfig });
    const doc = (await after.teams.findOne(team.id).exec())!;
    expect(doc.toJSON()).toEqual(team);
    const logo = { mascot: "fox", hiddenOnUniforms: true } as const;
    await doc.patch({ logo });
    expect((await after.teams.findOne(team.id).exec())!.toJSON().logo).toEqual(logo);
    await after.close();
  });

  it("keeps v5 teams as they are, with an automatic jersey, and then accepts a picked one", async () => {
    const { schema, migrationStrategies } = teamsV1CollectionConfig;
    const { jersey: _, ...v5Properties } = schema.properties;
    const v5Schema = {
      ...schema,
      version: 5,
      properties: v5Properties,
    } as unknown as RxJsonSchema<TeamRecord>;
    const { 6: _toV6, ...v5Strategies } = migrationStrategies;
    const name = `${DB_NAME_BASE}_jersey`;
    const storage = getRxStorageMemory();
    const team = {
      id: "ct_before_jerseys",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00.000Z",
      updatedAt: "2024-01-01T00:00:00.000Z",
      name: "Older",
      nameLowercase: "older",
      logo: { mascot: "fox", hiddenOnUniforms: true as const },
      metadata: {},
    };

    const before = await createRxDatabase({ name, storage, multiInstance: false });
    await before.addCollections({
      teams: { schema: v5Schema, migrationStrategies: v5Strategies },
    });
    await before.teams.insert(team);
    await before.close();

    const after = await createRxDatabase({ name, storage, multiInstance: false });
    await after.addCollections({ teams: teamsV1CollectionConfig });
    const doc = (await after.teams.findOne(team.id).exec())!;
    expect(doc.toJSON()).toEqual(team);
    const jersey = { front: "bigMascot", stripes: "none" } as const;
    await doc.patch({ jersey });
    expect((await after.teams.findOne(team.id).exec())!.toJSON().jersey).toEqual(jersey);
    await after.close();
  });
});
