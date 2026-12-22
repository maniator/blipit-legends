import { describe, expect, it } from "vitest";

import { generateSchedule } from "./generateSchedule";
import { findSeasonFormat, getTotalGameDays, SEASON_FORMATS } from "./presets";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";

describe("season formats", () => {
  it.each(SEASON_FORMATS)(
    "gives $teams teams $gamesPerTeam games each, one on every day",
    ({ preset, seasonLength, teams, gamesPerTeam, seriesLength }) => {
      const teamIds = Array.from({ length: teams }, (_, i) => `ct_${i}`);
      let made = 0;
      const { games } = generateSchedule({
        masterSeed: "formats",
        rulesetVersion: CURRENT_RULESET_VERSION,
        seasonId: "s_1",
        teamIds,
        gamesPerTeam,
        seriesLength,
        seasonTeamIdByCustomTeamId: Object.fromEntries(teamIds.map((id) => [id, id])),
        newGameId: () => `sg_${++made}`,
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

  it("doesn't know a combination that can't be started, and counts 14 days for it", () => {
    expect(findSeasonFormat("full", "sprint")).toBeUndefined();
    expect(getTotalGameDays("full", "sprint")).toBe(14);
  });
});
