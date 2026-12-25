import { describe, expect, it } from "vitest";

import {
  deriveDivisionStandings,
  divisionsOf,
  drawDivisionOrder,
  drawDivisions,
  sharedNameReason,
} from "./divisions";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";
import type { SeasonGameRecord } from "./types";

const TEAM_IDS = Array.from({ length: 16 }, (_, i) => `ct_${i}`);
const draw = (masterSeed: string) => drawDivisions(TEAM_IDS, { masterSeed, dhEnabled: true });

describe("drawDivisions", () => {
  it("puts every team in one of four divisions, and in the league of that division", () => {
    const { leagues, divisions } = draw("seed");
    expect(leagues.map(({ name }) => name)).toEqual(["East League", "West League"]);
    expect(divisions).toHaveLength(4);
    expect(divisions.flatMap(({ teamIds }) => teamIds).sort()).toEqual([...TEAM_IDS].sort());
    expect(new Set(divisions.map(({ id }) => id)).size).toBe(4);
    for (const league of leagues) {
      const own = divisions.filter(({ leagueId }) => leagueId === league.id);
      expect(own.map(({ teamIds }) => teamIds.length)).toEqual([4, 4]);
      expect(league.teamIds).toEqual(own.flatMap(({ teamIds }) => teamIds));
      expect(league.dhEnabled).toBe(true);
    }
  });

  it("follows from the seed, and leaves the given list alone", () => {
    const before = [...TEAM_IDS];
    expect(draw("a")).toEqual(draw("a"));
    expect(draw("a")).not.toEqual(draw("b"));
    expect(TEAM_IDS).toEqual(before);
  });

  it("refuses a number of teams that can't be split", () => {
    expect(() => drawDivisions(["a", "b"], { masterSeed: "s", dhEnabled: true })).toThrow(
      "2 teams can't be split",
    );
  });
});

describe("drawDivisions, set up by the player", () => {
  const build = (order: number[] | null, names: Record<string, string> = {}) =>
    drawDivisions(TEAM_IDS, { masterSeed: "seed", dhEnabled: true, setup: { order, names } });

  it("follows the given order, and keeps the draw without one", () => {
    const order = TEAM_IDS.map((_, i) => 15 - i);
    const { leagues, divisions } = build(order);
    expect(divisions[0].teamIds).toEqual(["ct_15", "ct_14", "ct_13", "ct_12"]);
    expect(leagues[1].teamIds).toEqual(TEAM_IDS.slice(0, 8).reverse());
    expect(build(null)).toEqual(draw("seed"));
    expect(build(drawDivisionOrder(16, "seed"))).toEqual(draw("seed"));
  });

  it("takes the names, but not the ids, and fills in what is empty", () => {
    const { leagues, divisions } = build(null, {
      league_east: " Blue  Coast ",
      league_west_south: "Desert",
      league_west_north: "  ",
    });
    expect(leagues.map(({ id, name }) => [id, name])).toEqual([
      ["league_east", "Blue Coast"],
      ["league_west", "West League"],
    ]);
    expect(divisions.map(({ name }) => name)).toEqual([
      "North Division",
      "South Division",
      "North Division",
      "Desert",
    ]);
    expect(divisions[3].id).toBe("league_west_south");
  });

  it.each([
    ["a team is there twice", TEAM_IDS.map((_, i) => (i === 3 ? 4 : i))],
    ["a team is missing", TEAM_IDS.slice(1).map((_, i) => i)],
    ["a place doesn't exist", TEAM_IDS.map((_, i) => i + 1)],
  ])("refuses an order in which %s", (_, order) => {
    expect(() => build(order)).toThrow("Every team must be in exactly one division.");
  });

  it("notices names that can't be told apart", () => {
    expect(sharedNameReason(build(null))).toBeNull();
    expect(sharedNameReason(build(null, { league_east: "west league" }))).toBe(
      `Two leagues can't both be called "West League".`,
    );
    expect(sharedNameReason(build(null, { league_west_south: "north division" }))).toBe(
      `Two divisions of "West League" can't both be called "north division".`,
    );
  });
});

describe("deriveDivisionStandings", () => {
  const { leagues, divisions } = draw("seed");
  const seasonTeams = TEAM_IDS.map((id) => ({ id: `st_${id}`, customTeamId: id }));
  const season = { leagues, featureFlags: { divisions }, rulesetVersion: CURRENT_RULESET_VERSION };
  const [north, south] = divisions.map(({ teamIds }) => teamIds.map((id) => `st_${id}`));
  const win = (home: string, away: string) =>
    ({
      homeSeasonTeamId: home,
      awaySeasonTeamId: away,
      status: "completed",
      boxscore: { homeScore: 5, awayScore: 2 },
    }) as unknown as SeasonGameRecord;

  it("ranks each division by all of its games, those against the other division included", () => {
    const games = [win(north[2], south[1]), win(south[3], north[0])];
    const tables = deriveDivisionStandings(season, seasonTeams, games);

    expect(tables.map(({ leagueName, division }) => `${leagueName}, ${division.name}`)).toEqual([
      "East League, North Division",
      "East League, South Division",
      "West League, North Division",
      "West League, South Division",
    ]);
    expect(tables.map(({ rows }) => rows.length)).toEqual([4, 4, 4, 4]);
    expect(tables[0].rows[0]).toMatchObject({ seasonTeamId: north[2], wins: 1, losses: 0 });
    expect(tables[0].rows[3]).toMatchObject({ seasonTeamId: north[0], wins: 0, losses: 1 });
    expect(tables[1].rows[0]).toMatchObject({ seasonTeamId: south[3], runDifferential: 3 });
    expect(tables[1].rows[3]).toMatchObject({ seasonTeamId: south[1], runDifferential: -3 });
  });

  it("compares level teams only with those of their own division", () => {
    const [a, b] = north;
    const [rival, victim] = south;
    // a, b and the rival are all 1-1. The rival beat a, but in the division only a's win over b counts.
    const games = [win(a, b), win(rival, a), win(b, victim), win(victim, rival)];
    const [table, other] = deriveDivisionStandings(season, seasonTeams, games);
    expect(table.rows.slice(0, 2)).toMatchObject([
      { seasonTeamId: a, wins: 1, losses: 1, wonTieBy: "head-to-head" },
      { seasonTeamId: b, wins: 1, losses: 1 },
    ]);
    expect(other.rows[0]).toMatchObject({ seasonTeamId: victim, wonTieBy: "head-to-head" });
  });

  it("is empty for a season without divisions", () => {
    expect(divisionsOf({})).toEqual([]);
    expect(divisionsOf({ featureFlags: { line: {} } })).toEqual([]);
    expect(deriveDivisionStandings({ leagues, rulesetVersion: 1 }, seasonTeams, [])).toEqual([]);
  });
});
