/**
 * The demo teams have to be the same on every device and in every version, so everything that is
 * saved about them is recorded here. New faces, another way to draw bodies or other ids must not
 * change it. Record it again only when a demo team is meant to change, and then think of the
 * devices that have it already: see `updateDemoTeams`.
 */
import { parseLook, playerLooks, shirtNumbers } from "@blipit/league";
import { demoRoster, demoTeamInput } from "@feat/customTeams/generation/demoRoster";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { makeCustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import path from "node:path";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { BallgameDb } from "@storage/db";
import type { PlayerRecord, TeamPlayer } from "@storage/types";
import { createTestDb } from "@test/helpers/db";
import { oldDemoTeams } from "@test/helpers/demoTeams";

let db: BallgameDb;

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
});
afterEach(async () => {
  await db.close();
});

const withoutTimes = (record: object) => ({ ...record, createdAt: "", updatedAt: "" });
const everyone = ({ lineup, bench, pitchers }: ReturnType<typeof demoRoster>): TeamPlayer[] => [
  ...lineup,
  ...bench,
  ...pitchers,
];

it("saves both demo teams just as recorded", async () => {
  const store = makeCustomTeamStore(() => Promise.resolve(db));
  for (const def of DEMO_TEAMS)
    await store.createCustomTeam(demoTeamInput(def), { id: def.demoId });
  const teams = await db.teams.find({ sort: [{ id: "asc" }] }).exec();
  const players = await db.players.find({ sort: [{ id: "asc" }] }).exec();
  const lines = [...teams, ...players].map((doc) => JSON.stringify(withoutTimes(doc.toJSON())));
  expect(lines).toHaveLength(2 + 2 * 26);
  await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot(
    path.join(__dirname, "demoTeams-now.jsonl"),
  );
});

it("leaves nothing about a demo player to be drawn", () => {
  for (const def of DEMO_TEAMS) {
    const { lineup, bench, pitchers } = demoRoster(def);
    const players = everyone({ lineup, bench, pitchers });
    const looks = playerLooks(def.demoId, { hitters: [...lineup, ...bench], pitchers });
    const numbers = shirtNumbers(def.demoId, players);
    for (const player of players) {
      expect(parseLook(player.look), player.name).toEqual(player.look);
      expect(looks.get(player.id), player.name).toEqual(player.look);
      expect(numbers.get(player.id), player.name).toBe(player.jerseyNumber);
      expect((player.batting ?? player.pitching)!.fielding, player.name).toBeTypeOf("number");
      if (player.role === "batter") expect(player.throwingHand, player.name).toMatch(/^[LR]$/);
    }
    expect(Object.keys(def.looks).sort()).toEqual(players.map(({ name }) => name).sort());
  }
});

it("keeps the look, number, ratings and hands that the first 17 of each team had in 1.4", () => {
  const now = new Map(DEMO_TEAMS.flatMap((def) => everyone(demoRoster(def))).map((p) => [p.id, p]));
  const facts = ({ name, handedness, jerseyNumber, look, batting, pitching }: TeamPlayer) => ({
    ...{ name, handedness, jerseyNumber, look },
    ratings: { ...(batting ?? pitching), fielding: undefined },
  });
  const old: PlayerRecord[] = oldDemoTeams().players;
  expect(old).toHaveLength(2 * 17);
  for (const player of old) expect(facts(now.get(player.id)!)).toEqual(facts(player as TeamPlayer));
});
