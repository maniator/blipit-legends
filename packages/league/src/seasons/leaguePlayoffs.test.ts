import { describe, expect, it } from "vitest";

import { fnv1a, seededRandom } from "../base";
import { type DivisionSetup, drawDivisions } from "./divisions";
import { generateSchedule } from "./generateSchedule";
import { isPlayoffGame, type PlayoffRound } from "./playoffGames";
import {
  FINAL_FORMAT,
  playoffFormatFor,
  playoffGamesToAdd,
  playoffPlaces,
  playoffSeriesOf,
  TWO_LEAGUE_FORMAT,
} from "./playoffs";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";
import { isSeasonOver, pickChampion } from "./seasonValues";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord } from "./types";

const TEAM_IDS = Array.from({ length: 16 }, (_, i) => `ct_${i}`);
const teams = TEAM_IDS.map((id) => ({ id: `st_${id}`, customTeamId: id }));
const teamIds = teams.map(({ id }) => id);

const play = (game: SeasonGameRecord, homeScore: number, awayScore: number): SeasonGameRecord => ({
  ...game,
  status: "completed",
  boxscore: { homeScore, awayScore },
});

const startSeason = (seed: number, setup?: DivisionSetup) => {
  const masterSeed = String(seed);
  const { leagues, divisions } = drawDivisions(TEAM_IDS, { masterSeed, dhEnabled: true, setup });
  return {
    id: `s_${seed}`,
    rulesetVersion: CURRENT_RULESET_VERSION,
    playoffFormat: playoffFormatFor(leagues),
    leagues,
    featureFlags: { divisions },
  };
};

/** The whole regular season, with scores from the seed. */
const playRegularSeason = (season: ReturnType<typeof startSeason>, rng: () => number) => {
  let made = 0;
  return season.leagues.flatMap((league) => {
    const { games } = generateSchedule({
      newGameId: () => `sg_${++made}`,
      newSeed: () => fnv1a(`${season.id}:${++made}`),
      masterSeed: `${season.id}:${league.id}`,
      rulesetVersion: season.rulesetVersion,
      teamIds: league.teamIds,
      divisions: season.featureFlags.divisions
        .filter(({ leagueId }) => leagueId === league.id)
        .map((division) => division.teamIds),
      gamesPerTeam: 60,
      seriesLength: 3,
      seasonId: season.id,
      seasonTeamIdByCustomTeamId: Object.fromEntries(teams.map((t) => [t.customTeamId, t.id])),
    });
    return games.map((game) => {
      const awayScore = Math.floor(rng() * 8);
      const homeScore = Math.floor(rng() * 8);
      return play(
        { ...game, claimedBy: null },
        homeScore + Number(homeScore === awayScore),
        awayScore,
      );
    });
  });
};

/**
 * Plays the playoffs. Whether the home team wins a game depends on the game alone, and `rng`
 * decides in which order the games of a day are played.
 */
const playPlayoffs = (
  season: ReturnType<typeof startSeason>,
  regular: SeasonGameRecord[],
  rng: () => number,
) => {
  const add = (games: SeasonGameRecord[]) => [
    ...games,
    ...playoffGamesToAdd({ season, games, teams }),
  ];
  let games = add(regular);
  for (;;) {
    const left = games.filter(({ status }) => status !== "completed");
    if (left.length === 0) return games;
    const today = Math.min(...left.map(({ gameDay }) => gameDay));
    const choices = left.filter(({ gameDay }) => gameDay === today);
    const next = choices[Math.floor(rng() * choices.length)];
    const homeWins = seededRandom(parseInt(next.derivedSeed.slice(0, 7), 36) || 1)() < 0.5;
    games = add(
      games.map((game) => (game === next ? play(game, homeWins ? 3 : 1, homeWins ? 1 : 3) : game)),
    );
  }
};

const roundsOf = (season: ReturnType<typeof startSeason>, games: SeasonGameRecord[]) =>
  Object.fromEntries(playoffSeriesOf(games, season).map((series) => [series.round, series]));

describe("playoffs of two leagues", () => {
  it("come with every new season of 16 teams, whatever was chosen for a smaller one", () => {
    const { leagues } = startSeason(1);
    expect(playoffFormatFor(leagues, FINAL_FORMAT)).toBe(TWO_LEAGUE_FORMAT);
    expect(playoffFormatFor(leagues.map((l) => ({ teamIds: l.teamIds.slice(4) })))).toBeNull();
  });

  it("follow the divisions that the player set up", () => {
    const order = TEAM_IDS.map((_, i) => 15 - i);
    const season = startSeason(1, { order, names: { league_east: "Coast" } });
    const rng = seededRandom(5);
    const regular = playRegularSeason(season, rng);
    // The divisions are 15 to 12, 11 to 8, 7 to 4 and 3 to 0.
    const divisionOf = (id: string) => Math.floor((15 - teamIds.indexOf(id)) / 4);
    playoffPlaces(season, regular, teams).forEach((places, league) => {
      expect(places.slice(0, 2).map(divisionOf).sort()).toEqual([2 * league, 2 * league + 1]);
      expect(places.map((id) => Math.floor(divisionOf(id) / 2))).toEqual(Array(8).fill(league));
    });

    const games = playPlayoffs(season, regular, rng);
    const { final } = roundsOf(season, games);
    expect([final.higherSeed, final.lowerSeed].map((id) => divisionOf(id) < 2).sort()).toEqual([
      false,
      true,
    ]);
    expect(final.winner).not.toBeNull();
    expect(isSeasonOver(games, season)).toBe(true);
  });

  it("put the winners of the divisions first, even with a worse record", () => {
    const season = startSeason(1);
    const [north, south] = season.featureFlags.divisions.map(({ teamIds: ids }) =>
      ids.map((id) => `st_${id}`),
    );
    const win = (gameDay: number, home: string, away: string) =>
      play(
        {
          id: `${gameDay}${home}`,
          gameDay,
          homeSeasonTeamId: home,
          awaySeasonTeamId: away,
        } as SeasonGameRecord,
        3,
        1,
      );
    const games = [
      ...[1, 2, 3].map((day) => win(day, north[0], north[3])),
      ...[1, 2].map((day) => win(day, north[1], north[2])),
      win(1, south[2], south[0]),
    ];
    expect(playoffPlaces(season, games, teams)[0].slice(0, 3)).toEqual([
      north[0],
      south[2],
      north[1],
    ]);
  });

  // 200 seasons in parts, because all of them together can take GitHub's machines over a minute.
  it.each([0, 50, 100, 150])("end each of 50 seasons with one champion, from seed %i", (from) => {
    const finalLengths = new Set<number>();
    for (let seed = from; seed < from + 50; seed++) {
      const season = startSeason(seed);
      const regular = playRegularSeason(season, seededRandom(seed));
      const games = playPlayoffs(season, regular, seededRandom(seed));
      const rounds = roundsOf(season, games);

      expect(isSeasonOver(games, season)).toBe(true);
      const final = rounds.final;
      expect(pickChampion(games, teamIds, season)).toBe(final.winner);
      expect(final.wins[final.winner!]).toBe(4);
      expect(final.wins[final.loser!]).toBeLessThan(4);
      finalLengths.add(final.games.length);

      // The better record hosts the final.
      const winPctOf = new Map(
        deriveStandings(regular, teamIds, season.rulesetVersion).map(
          (row) => [row.seasonTeamId, row.winPct] as const,
        ),
      );
      expect(winPctOf.get(final.higherSeed)).toBeGreaterThanOrEqual(winPctOf.get(final.lowerSeed)!);

      // No round starts before the one before it is over.
      const daysOf = (part: RegExp) =>
        Object.values(rounds)
          .filter(({ round }) => part.test(round))
          .flatMap((one) => one.games.map(({ gameDay }) => gameDay));
      const [semis, leagueFinals, last] = [/semi/, /^(east|west)-final/, /^final/].map(daysOf);
      expect(Math.max(...semis)).toBeLessThan(Math.min(...leagueFinals));
      expect(Math.max(...leagueFinals)).toBeLessThan(Math.min(...last));

      const places = playoffPlaces(season, regular, teams);
      for (const [i, league] of ["east", "west"].entries()) {
        const seeds = (round: string) => {
          const { higherSeed, lowerSeed } = rounds[round as PlayoffRound];
          return [higherSeed, lowerSeed].map((id) => places[i].indexOf(id));
        };
        expect(seeds(`${league}-semi1`)).toEqual([0, 3]);
        expect(seeds(`${league}-semi2`)).toEqual([1, 2]);
        const [first, second] = seeds(`${league}-final`);
        expect(first).toBeLessThan(second);
        expect(first).toBeGreaterThanOrEqual(0);
        const leagueFinal = rounds[`${league}-final`];
        expect(leagueFinal.wins[leagueFinal.winner!]).toBe(3);
        expect([final.higherSeed, final.lowerSeed]).toContain(leagueFinal.winner);
      }

      // Nobody plays twice on a day, and every game has its own seed.
      const slots = games.flatMap((game) =>
        [game.homeSeasonTeamId, game.awaySeasonTeamId].map((id) => `${game.gameDay} ${id}`),
      );
      expect(new Set(slots).size).toBe(slots.length);
      expect(new Set(games.map(({ derivedSeed }) => derivedSeed)).size).toBe(games.length);

      const inOrder = (all: SeasonGameRecord[]) =>
        all.filter(isPlayoffGame).sort((a, b) => a.id.localeCompare(b.id));
      const again = playPlayoffs(season, regular, seededRandom(seed + 1000));
      expect(inOrder(again)).toEqual(inOrder(games));
    }
    expect([...finalLengths].sort()).toEqual([4, 5, 6, 7]);
  });

  it("gives the higher team of the final games one, two, six and seven at home", () => {
    for (let seed = 0; ; seed++) {
      const season = startSeason(seed);
      const regular = playRegularSeason(season, seededRandom(seed));
      const { final } = roundsOf(season, playPlayoffs(season, regular, seededRandom(seed)));
      if (final.games.length < 7) continue;
      const hosts = final.games.map(
        ({ homeSeasonTeamId }) => homeSeasonTeamId === final.higherSeed,
      );
      expect(hosts).toEqual([true, true, false, false, false, true, true]);
      return;
    }
  });
});
