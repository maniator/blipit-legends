import { CURRENT_RULESET_VERSION } from "@blipit/league";
import { generateSchedule } from "@feat/league/schedule/generateSchedule";
import { getRngState, reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { umpiresForSeasonGame, umpiresForSeed } from "./assignUmpires";
import { UMPIRE_CREWS } from "./pool";
import type { GameUmpires } from "./types";

const pool = UMPIRE_CREWS.flat();
const idsOf = (u: GameUmpires) => [u.plate, u.first, u.second, u.third].map(({ id }) => id);
const crewKey = (u: GameUmpires) => idsOf(u).sort().join();
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

describe("umpire pool", () => {
  it("has 40 umpires with unique ids and names", () => {
    expect(new Set(pool.map((u) => u.id)).size).toBe(40);
    expect(new Set(pool.map((u) => u.name)).size).toBe(40);
  });

  it("matches the real spread of missed calls: 5% to 9%, averaging 7.2%", () => {
    const rates = pool.map((u) => u.missRate);
    expect(Math.min(...rates)).toBe(50);
    expect(Math.max(...rates)).toBe(90);
    expect(mean(rates)).toBeCloseTo(72, 1);
  });

  it("does not make wide or tight umpires better or worse overall", () => {
    for (const zone of ["wide", "tight", "average"] as const) {
      const rates = pool.filter((u) => u.zone === zone).map((u) => u.missRate);
      expect(rates.length).toBeGreaterThanOrEqual(12);
      expect(Math.abs(mean(rates) - 72)).toBeLessThan(2);
    }
  });
});

describe("umpiresForSeed", () => {
  it("brings back the same umpires for the same seed", () => {
    expect(umpiresForSeed("30nl0i")).toEqual(umpiresForSeed("30nl0i"));
  });

  it("leaves the game's random sequence alone", () => {
    reinitSeed("30nl0i");
    const before = getRngState();
    umpiresForSeed("30nl0i");
    expect(getRngState()).toBe(before);
  });

  it("gives every umpire a fair share of plate games", () => {
    const counts = new Map<string, number>();
    const games = 8000;
    for (let i = 0; i < games; i++) {
      const { id } = umpiresForSeed((i * 7919).toString(36)).plate;
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    expect(counts.size).toBe(40);
    const fair = games / 40;
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(fair * 0.6);
      expect(count).toBeLessThan(fair * 1.4);
    }
  });
});

describe("umpiresForSeasonGame", () => {
  const teamIds = Array.from({ length: 8 }, (_, i) => `ct_${i}`);
  const makeSchedule = (seasonId: string, seriesLength = 2) =>
    generateSchedule({
      masterSeed: "abc",
      leagueIndex: 0,
      rulesetVersion: CURRENT_RULESET_VERSION,
      teamIds,
      gamesPerTeam: 7 * seriesLength,
      seriesLength,
      seasonId,
      seasonTeamIdByCustomTeamId: Object.fromEntries(teamIds.map((id) => [id, `st_${id}`])),
    }).games;

  const games = makeSchedule("season-1");
  const assign = (game: (typeof games)[number]) =>
    umpiresForSeasonGame({ seasonKey: "season-1", game: game, schedule: games });

  it("never books an umpire twice on one day", () => {
    const days = new Set(games.map((g) => g.gameDay));
    expect(days.size).toBe(14);
    for (const day of days) {
      const ids = games.filter((g) => g.gameDay === day).flatMap((g) => idsOf(assign(g)));
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("has enough umpires for the eight games a day of two leagues", () => {
    const leagues = ["e", "w"].map((name) => teamIds.map((id) => `${name}_${id}`));
    const all = leagues.flatMap(
      (ids, leagueIndex) =>
        generateSchedule({
          masterSeed: "abc",
          leagueIndex,
          rulesetVersion: CURRENT_RULESET_VERSION,
          teamIds: ids,
          divisions: [ids.slice(0, 4), ids.slice(4)],
          gamesPerTeam: 60,
          seriesLength: 3,
          seasonId: "season-1",
          seasonTeamIdByCustomTeamId: Object.fromEntries(ids.map((id) => [id, id])),
        }).games,
    );
    for (let day = 0; day < 60; day += 3) {
      const ids = all
        .filter((game) => game.gameDay === day)
        .flatMap((game) =>
          idsOf(umpiresForSeasonGame({ seasonKey: "season-1", game, schedule: all })),
        );
      expect(ids).toHaveLength(32);
      expect(new Set(ids).size).toBe(32);
    }
  });

  it("keeps a crew for the series and moves first base to the plate the next day", () => {
    const long = makeSchedule("season-1", 4);
    for (const seriesId of new Set(long.map((g) => g.seriesId))) {
      const series = long
        .filter((g) => g.seriesId === seriesId)
        .sort((a, b) => a.gameDay - b.gameDay)
        .map((g) => umpiresForSeasonGame({ seasonKey: "season-1", game: g, schedule: long }));
      expect(new Set(series.map(crewKey)).size).toBe(1);
      for (let i = 1; i < series.length; i++) {
        expect(series[i].plate).toEqual(series[i - 1].first);
        expect(series[i].third).toEqual(series[i - 1].plate);
      }
      expect(new Set(series.map((u) => u.plate.id)).size).toBe(4);
    }
  });

  it("does not send a team the same crew in back-to-back series", () => {
    for (const teamId of teamIds.map((id) => `st_${id}`)) {
      const crews = games
        .filter((g) => g.homeSeasonTeamId === teamId || g.awaySeasonTeamId === teamId)
        .sort((a, b) => a.gameDay - b.gameDay)
        .map((g) => crewKey(assign(g)));
      for (let i = 2; i < crews.length; i++) expect(crews[i]).not.toBe(crews[i - 2]);
    }
  });

  it("does not depend on the order the schedule is loaded in", () => {
    const reversed = [...games].reverse();
    for (const game of games) {
      expect(
        umpiresForSeasonGame({ seasonKey: "season-1", game: game, schedule: reversed }),
      ).toEqual(assign(game));
    }
  });

  it("gives every umpire who works a season a turn at the plate", () => {
    const counts = new Map(pool.map(({ id }) => [id, 0]));
    for (const game of games) {
      const { id } = assign(game).plate;
      counts.set(id, counts.get(id)! + 1);
    }
    expect(Math.min(...counts.values())).toBeGreaterThanOrEqual(1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  });

  it("shares plate games evenly across seasons", () => {
    const seasons = 300;
    const counts = new Map(pool.map(({ id }) => [id, 0]));
    for (let i = 0; i < seasons; i++) {
      const seasonId = `se_${(i * 7919 + 100000).toString(36)}`;
      for (const game of games) {
        const { id } = umpiresForSeasonGame({ seasonKey: seasonId, game, schedule: games }).plate;
        counts.set(id, counts.get(id)! + 1);
      }
    }
    const fair = (games.length * seasons) / 40;
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(fair * 0.85);
      expect(count).toBeLessThan(fair * 1.15);
    }
  });

  it("leaves the game's random sequence alone", () => {
    reinitSeed("30nl0i");
    const before = getRngState();
    assign(games[0]);
    expect(getRngState()).toBe(before);
  });

  it("gives every crew an even chance to open a season", () => {
    const seasons = 4000;
    const openers = new Map<string, number>();
    const game = { seriesId: "s", gameDay: 0 };
    for (let i = 0; i < seasons; i++) {
      const seasonId = `se_${(i * 7919 + 100000).toString(36)}`;
      const key = crewKey(umpiresForSeasonGame({ seasonKey: seasonId, game, schedule: [game] }));
      openers.set(key, (openers.get(key) ?? 0) + 1);
    }
    expect(openers.size).toBe(10);
    for (const count of openers.values()) {
      expect(count).toBeGreaterThan(seasons * 0.06);
      expect(count).toBeLessThan(seasons * 0.14);
    }
  });
});
