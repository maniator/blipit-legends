import { describe, expect, it } from "vitest";

import { LONGEST_SEASON } from "../stats";
import { generateSchedule } from "./generateSchedule";
import { findSeasonFormat, getTotalGameDays, SEASON_FORMATS } from "./presets";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";

describe("season formats", () => {
  it.each(SEASON_FORMATS)(
    "gives $teams teams $gamesPerTeam games each, one on every day",
    ({ preset, seasonLength, teams, gamesPerTeam, seriesLength, hasDivisions }) => {
      // Each of the two leagues of a season with divisions has a schedule of its own.
      const teamsPerSchedule = hasDivisions ? teams / 2 : teams;
      const teamIds = Array.from({ length: teamsPerSchedule }, (_, i) => `ct_${i}`);
      let made = 0;
      const { games } = generateSchedule({
        masterSeed: "formats",
        rulesetVersion: CURRENT_RULESET_VERSION,
        seasonId: "s_1",
        teamIds,
        divisions: hasDivisions && [teamIds.slice(0, 4), teamIds.slice(4)],
        gamesPerTeam,
        seriesLength,
        seasonTeamIdByCustomTeamId: Object.fromEntries(teamIds.map((id) => [id, id])),
        newGameId: () => `sg_${++made}`,
        newSeed: () => `seed${++made}`,
      });

      for (const id of teamIds) {
        const atHome = games.filter((game) => game.homeSeasonTeamId === id).length;
        const mayBeOff = gamesPerTeam === 14 ? 1 : 0;
        expect(Math.abs(atHome - gamesPerTeam / 2)).toBe(mayBeOff);
      }

      const days = getTotalGameDays(preset, seasonLength);
      const everyDay = Array.from({ length: days }, (_, day) => day);
      for (const id of teamIds) {
        const ownDays = games
          .filter((game) => game.homeSeasonTeamId === id || game.awaySeasonTeamId === id)
          .map((game) => game.gameDay)
          .sort((a, b) => a - b);
        expect(ownDays).toEqual(everyDay);
      }
      expect(days).toBe(gamesPerTeam);
    },
  );

  it("offers eight teams 14, 28 or 42 games", () => {
    const games = SEASON_FORMATS.filter(({ teams }) => teams === 8).map((f) => f.gamesPerTeam);
    expect(games).toEqual([14, 28, 42]);
  });

  it("offers sixteen teams 60 games", () => {
    expect(findSeasonFormat("standard", "standard")).toMatchObject({ teams: 16, gamesPerTeam: 60 });
  });

  it("asks career leaders for no more than the longest season", () => {
    expect(LONGEST_SEASON).toBe(Math.max(...SEASON_FORMATS.map((f) => f.gamesPerTeam)));
  });

  it("refuses divisions that don't fit the season", () => {
    const schedule = (divisions: string[][], gamesPerTeam = 60) =>
      generateSchedule({
        masterSeed: "s",
        rulesetVersion: CURRENT_RULESET_VERSION,
        seasonId: "s_1",
        teamIds: [..."abcdefgh"],
        divisions,
        gamesPerTeam,
        seriesLength: 3,
        seasonTeamIdByCustomTeamId: Object.fromEntries([..."abcdefgh"].map((id) => [id, id])),
        newGameId: () => "sg",
        newSeed: () => "seed",
      });
    expect(() => schedule([[..."abcd"], [..."efgx"]])).toThrow("every team of the league once");
    expect(() => schedule([[..."abcd"], [..."efgh"]], 57)).toThrow("gamesPerTeam=57");
  });

  it("doesn't know a combination that can't be started, and counts 14 days for it", () => {
    expect(findSeasonFormat("full", "sprint")).toBeUndefined();
    expect(getTotalGameDays("full", "sprint")).toBe(14);
  });
});
