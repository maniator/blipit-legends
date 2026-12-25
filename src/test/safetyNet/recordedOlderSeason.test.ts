/**
 * A season that was started by an older version of the app goes on exactly as it would have there,
 * playoffs included: with the same seeds, scores, standings and champion.
 *
 * recordedSeason.ruleset5.txt is recordedSeason.txt as it was before one seed decided everything
 * about a season. Never record it again: a failure means that leagues being played would change.
 */
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { readFileSync } from "fs";
import path from "path";
import { afterAll, expect, it, vi } from "vitest";

import { _resetDbSingletonForTests, getDb } from "@storage/db";

import { playAndDescribe } from "./playRecordedSeason";

vi.mock("@feat/gameplay/engineAdapter", async (importActual) => ({
  ...(await importActual<typeof import("@feat/gameplay/engineAdapter")>()),
  runNewEngineGameSim: async (options: HeadlessGameOptions) =>
    (await import("./madeUpGame")).playMadeUpGame(options),
}));

afterAll(_resetDbSingletonForTests);

it("finishes a season from before as it was recorded", async () => {
  const recorded = readFileSync(path.join(__dirname, "recordedSeason.ruleset5.txt"), "utf8");
  const db = await getDb();
  const [created] = recorded.split("\n\n");
  const moments = { createdAt: 1, updatedAt: 1 };
  const missing: Record<string, object> = { teams: moments, seasons: { createdAt: 1 } };
  for (const line of created.split("\n").slice(1)) {
    const collection = line.slice(0, line.indexOf(" "));
    const row = JSON.parse(line.slice(collection.length)) as { id: string };
    await db[collection as "seasons"].insert({ ...row, ...missing[collection] } as never);
  }
  const seasons = await db.seasons.find().exec();
  expect(seasons.map(({ rulesetVersion }) => rulesetVersion)).toEqual([5]);

  const finished = await playAndDescribe(seasons[0].id);

  // One line at a time, because all of it together makes a failure that nobody can read.
  const [lines, expected] = [finished.split("\n"), recorded.split("\n")];
  expect(lines.find((line, i) => line !== expected[i])).toBeUndefined();
  expect(lines).toHaveLength(expected.length);
}, 60_000);
