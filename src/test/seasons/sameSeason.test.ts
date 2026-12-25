/**
 * A season is worked out from its seed: whoever plays it, on whatever device and in whatever order,
 * gets the same schedule, scores, standings, playoffs and champion. The setup page promises this.
 *
 * The games are made up here, which is quick. sameSeason.realGames.test.ts really plays them.
 */
import { CURRENT_RULESET_VERSION, isPlayoffGame } from "@blipit/league";
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { LeagueStore } from "@feat/league/storage/leagueStore";
import { describe, expect, it, vi } from "vitest";

import {
  describeSeason,
  expectSameSeason,
  newDevice,
  playInOtherOrder,
  readRows,
  startSeason,
} from "@test/helpers/wholeSeason";

vi.mock("@storage/db", async (importActual) => ({
  ...(await importActual<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));
vi.mock("@feat/gameplay/engineAdapter", async (importActual) => ({
  ...(await importActual<typeof import("@feat/gameplay/engineAdapter")>()),
  runNewEngineGameSim: async (options: HeadlessGameOptions) =>
    (await import("../safetyNet/madeUpGame")).playMadeUpGame(options),
}));

const playAll = async (masterSeed: string) => {
  const db = await newDevice();
  const { id } = await startSeason(masterSeed);
  await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });
  return describeSeason(db);
};

/** The seeds of games are the first word of what is said about them. */
const seedsOf = (games: Record<string, string>) =>
  Object.values(games).map((text) => text.split(" ")[0]);

describe("two seasons from the same seed", () => {
  it("are the same to the last out, on another device with other IDs", async () => {
    const first = await playAll("same");
    expect(Object.keys(first.games).length).toBeGreaterThan(56);
    expect(first.champion).toBeTruthy();
    expectSameSeason(await playAll("same"), first);
    // Somebody typed a space too many.
    expect((await playAll(" same ")).games).toEqual(first.games);
  });

  it("break the last ties the same way, for which there are only random IDs", async () => {
    const orders = [];
    for (let device = 1; device <= 5; device++) {
      const db = await newDevice();
      const { id } = await startSeason("ties");
      const { standings } = await describeSeason(db);
      orders.push(standings.join());
      expect(id).toMatch(/^s_/);
    }
    // Nobody has played, so all eight are level.
    expect(new Set(orders).size).toBe(1);
  });

  it("are the same in any order of the games, with the app closed in between", async () => {
    const straight = await playAll("order");
    const db = await newDevice();
    await startSeason("order");
    expectSameSeason(await describeSeason(await playInOtherOrder(db)), straight);
  });
});

describe("the schedule", () => {
  it("doesn't depend on the order in which the teams were picked", async () => {
    const first = await newDevice();
    await startSeason("any");
    const rows = await readRows(first);
    const teamIds = rows.teams.map(({ id }) => id as string);
    const schedule = async (picked: string[]) => {
      // Only the teams, which are in no season there.
      const db = await newDevice({
        ...rows,
        ...{ seasons: [], seasonTeams: [], seasonGames: [], seasonPlayerState: [] },
      });
      await LeagueStore.createSeason({
        name: "Picked",
        masterSeed: "picked",
        preset: "mini",
        seasonLength: "sprint",
        leagues: [{ id: "one", name: "One", teamIds: picked, dhEnabled: true }],
      });
      const { games, standings } = await describeSeason(db);
      return { games, standings };
    };
    const expected = await schedule(teamIds);
    expect(await schedule([...teamIds].reverse())).toEqual(expected);
    expect(await schedule([...teamIds.slice(3), ...teamIds.slice(0, 3)])).toEqual(expected);
  });

  it("of two leagues is the same on another device, and no two of its games share a seed", async () => {
    const start = async () => {
      const db = await newDevice();
      await LeagueStore.quickStart({
        masterSeed: "leagues",
        dhEnabled: true,
        format: { preset: "standard", seasonLength: "standard" },
        autogenOptions: { count: 16, theme: "classic", parity: "balanced" },
      });
      return (await describeSeason(db)).games;
    };
    const games = await start();
    const seeds = seedsOf(games);
    expect(seeds.length).toBeGreaterThan(400);
    expect(new Set(seeds).size).toBe(seeds.length);
    expect(await start()).toEqual(games);
  });
});

describe("another seed", () => {
  it("gives another season with other seeds, though two new ones never share theirs", async () => {
    const [one, two] = [await playAll("one"), await playAll("two")];
    expect(Object.keys(two.games)).not.toEqual(Object.keys(one.games));
    const known = new Set(seedsOf(one.games));
    expect(seedsOf(two.games).filter((seed) => known.has(seed))).toEqual([]);
  });

  it("is drawn for the next season of the same teams", async () => {
    const db = await newDevice();
    const { id, masterSeed, rulesetVersion } = await startSeason("next");
    expect(rulesetVersion).toBe(CURRENT_RULESET_VERSION);
    await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });
    const next = await LeagueStore.playNextSeason(id);
    expect(next.masterSeed).not.toBe(masterSeed);
    await LeagueStore.playAhead({ seasonId: next.id, withPlayoffs: true });

    const gamesOf = async (seasonId: string) =>
      (await db.seasonGames.find({ selector: { seasonId } }).exec()).map((game) => game.toJSON());
    const [before, after] = [await gamesOf(id), await gamesOf(next.id)];
    expect(before.some(isPlayoffGame) && after.some(isPlayoffGame)).toBe(true);
    const known = new Set(before.map(({ derivedSeed }) => derivedSeed));
    expect(after.filter(({ derivedSeed }) => known.has(derivedSeed))).toEqual([]);
  });
});
