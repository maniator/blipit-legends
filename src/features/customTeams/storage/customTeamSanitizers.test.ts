import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { CreateCustomTeamInput } from "@storage/types";
import { makePlayer as makeSharedPlayer } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import { buildRoster, sanitizePlayer } from "./customTeamSanitizers";
import { makeCustomTeamStore } from "./customTeamStore";

describe("permanent player IDs", () => {
  it("gives a player from the editor a new one, and keeps one that a player already has", () => {
    const fresh = makeSharedPlayer({ id: "ep_1" });
    expect(sanitizePlayer(fresh, { index: 0 }).id).toMatch(/^p_[\w-]{12}$/);

    const { lineup } = buildRoster({ lineup: [fresh, makeSharedPlayer({ id: "p_kept" }), fresh] });
    expect(lineup[1].id).toBe("p_kept");
    expect(lineup[0].id).not.toBe(lineup[2].id);
  });
});

describe("sanitizePlayer — fingerprint storage", () => {
  const makeStoreInput = (
    overrides: Partial<CreateCustomTeamInput> = {},
  ): CreateCustomTeamInput => ({
    name: "Test Team",
    roster: {
      lineup: [makeSharedPlayer()],
      bench: [],
      pitchers: [],
    },
    ...overrides,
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

  it("stores a fingerprint on each player when a team is created", async () => {
    const id = await store.createCustomTeam(
      makeStoreInput({
        roster: {
          lineup: [makeSharedPlayer({ id: "p_fp1", name: "Fingerprint Batter" })],
          bench: [],
          pitchers: [
            makeSharedPlayer({
              id: "p_fp2",
              name: "Fingerprint Pitcher",
              role: "pitcher",
              pitching: { velocity: 55, control: 55, movement: 50, stamina: 60 },
            }),
          ],
        },
      }),
    );
    const team = await store.getCustomTeam(id);
    expect(team?.roster.lineup[0].fingerprint).toBeTruthy();
    expect(team?.roster.pitchers[0].fingerprint).toBeTruthy();
  });

  it("fingerprint matches buildPlayerSig result", async () => {
    const { buildPlayerSig } = await import("./customTeamExportImport");
    const player = makeSharedPlayer({ id: "p_sig", name: "Sig Check" });
    const id = await store.createCustomTeam(
      makeStoreInput({ roster: { lineup: [player], bench: [], pitchers: [] } }),
    );
    const team = await store.getCustomTeam(id);
    const stored = team?.roster.lineup[0];
    expect(stored?.fingerprint).toBe(buildPlayerSig(stored!));
  });
});
