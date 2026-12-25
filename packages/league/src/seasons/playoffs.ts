/**
 * The playoffs after a regular season: a final between the top two, semifinals between the top
 * four and then a final, or both leagues with playoffs of their own whose winners meet.
 *
 * Their games are ordinary season games with an id of their own, so that everything that plays,
 * saves or shows a league game works for them too. They never count in the standings.
 */
import { deriveDivisionStandings } from "./divisions";
import { finalScoreOf } from "./finalScore";
import { isPlayoffGame, playoffGameId, playoffGameOf, type PlayoffRound } from "./playoffGames";
import { playoffSeedKey, type PlayoffSeeds, playoffSeedsOf } from "./playoffSeeds";
import { deriveScheduledGameSeed } from "./scheduledGameSeed";
import { countRecords, deriveStandings, rankTeams } from "./standings";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord, TeamStandingRow } from "./types";

/** The `playoffFormat` of a season. Older seasons have none: the best record wins the title. */
export const FINAL_FORMAT = "final";
export const FOUR_TEAM_FORMAT = "four-teams";

export const TWO_LEAGUE_FORMAT = "two-leagues";

type BestOf = 3 | 5 | 7;

/** Where a team of a series comes from: its place in the standings, or a series it won. */
type Source = { place: number; league?: number } | { winnerOf: PlayoffRound };

interface SeriesPlan {
  round: PlayoffRound;
  bestOf: BestOf;
  /** Series of one stage are played on the same days. The next stage waits for all of them. */
  stage: number;
  teams: [Source, Source];
}

const semifinals = (
  rounds: [PlayoffRound, PlayoffRound],
  { stage, league }: { stage: number; league?: number },
): SeriesPlan[] => [
  {
    round: rounds[0],
    bestOf: 3,
    stage,
    teams: [
      { place: 0, league },
      { place: 3, league },
    ],
  },
  {
    round: rounds[1],
    bestOf: 3,
    stage,
    teams: [
      { place: 1, league },
      { place: 2, league },
    ],
  },
];

/** The series of each format, in the order they are played. */
const FORMATS: Record<string, SeriesPlan[]> = {
  [FINAL_FORMAT]: [{ round: "final", bestOf: 3, stage: 0, teams: [{ place: 0 }, { place: 1 }] }],
  [FOUR_TEAM_FORMAT]: [
    ...semifinals(["semi1", "semi2"], { stage: 0 }),
    { round: "final", bestOf: 5, stage: 1, teams: [{ winnerOf: "semi1" }, { winnerOf: "semi2" }] },
  ],
  [TWO_LEAGUE_FORMAT]: [
    ...semifinals(["east-semi1", "east-semi2"], { stage: 0, league: 0 }),
    ...semifinals(["west-semi1", "west-semi2"], { stage: 0, league: 1 }),
    {
      round: "east-final",
      bestOf: 5,
      stage: 1,
      teams: [{ winnerOf: "east-semi1" }, { winnerOf: "east-semi2" }],
    },
    {
      round: "west-final",
      bestOf: 5,
      stage: 1,
      teams: [{ winnerOf: "west-semi1" }, { winnerOf: "west-semi2" }],
    },
    {
      round: "final",
      bestOf: 7,
      stage: 2,
      teams: [{ winnerOf: "east-final" }, { winnerOf: "west-final" }],
    },
  ],
};

/** With fewer teams, the season would decide next to nothing. */
const MIN_TEAMS_FOR_FINAL = 4;
/** With fewer, half of the teams or more would go on. */
export const MIN_TEAMS_FOR_FOUR_TEAM_PLAYOFF = 8;

/** What a season says about how it is decided. */
export type SeasonRules = Pick<SeasonRecord, "rulesetVersion" | "playoffFormat">;

/**
 * How a new season with these leagues ends. Null means that the best record wins the title.
 *
 * @param wanted What the player chose. A season too small for it gets the final.
 */
export const playoffFormatFor = (
  leagues: { teamIds: string[] }[],
  wanted: string | null = null,
): string | null => {
  if (
    leagues.length === 2 &&
    leagues.every(({ teamIds }) => teamIds.length >= MIN_TEAMS_FOR_FOUR_TEAM_PLAYOFF)
  ) {
    return TWO_LEAGUE_FORMAT;
  }
  if (leagues.length !== 1) return null;
  const teamCount = leagues[0].teamIds.length;
  if (wanted === FOUR_TEAM_FORMAT && teamCount >= MIN_TEAMS_FOR_FOUR_TEAM_PLAYOFF) return wanted;
  return teamCount >= MIN_TEAMS_FOR_FINAL ? FINAL_FORMAT : null;
};

const plansOf = (playoffFormat: string | null | undefined): SeriesPlan[] =>
  (playoffFormat && FORMATS[playoffFormat]) || [];

export const hasPlayoffs = ({ playoffFormat }: Pick<SeasonRules, "playoffFormat">): boolean =>
  plansOf(playoffFormat).length > 0;

/** Whether more than two teams play for the title. */
export const hasSemifinals = ({ playoffFormat }: Pick<SeasonRules, "playoffFormat">): boolean =>
  plansOf(playoffFormat).length > 1;

export interface PlayoffSeries {
  round: PlayoffRound;
  bestOf: BestOf;
  /** In the order they are played. The last one may not have been played yet. */
  games: SeasonGameRecord[];
  /** Season team ids. The team that finished higher hosts the first game. */
  higherSeed: string;
  lowerSeed: string;
  /** Games won, by season team id. */
  wins: Record<string, number>;
  winner: string | null;
  loser: string | null;
}

/** The games at the team that finished higher. */
const HOME_GAMES: Record<BestOf, number[]> = { 3: [1, 3], 5: [1, 2, 5], 7: [1, 2, 6, 7] };

const isAtHigherSeed = (number: number, bestOf: BestOf): boolean =>
  HOME_GAMES[bestOf].includes(number);

const winsNeeded = (bestOf: BestOf): number => (bestOf + 1) / 2;

const seriesOf = (
  seasonGames: SeasonGameRecord[],
  round: PlayoffRound,
  bestOf: BestOf,
): PlayoffSeries | null => {
  const numberOf = (game: SeasonGameRecord) => playoffGameOf(game)?.number ?? 0;
  const games = seasonGames
    .filter((game) => playoffGameOf(game)?.round === round)
    .sort((a, b) => numberOf(a) - numberOf(b));
  if (games.length === 0) return null;

  const { homeSeasonTeamId: higherSeed, awaySeasonTeamId: lowerSeed } = games[0];
  const wins = { [higherSeed]: 0, [lowerSeed]: 0 };
  for (const game of games) {
    const score = finalScoreOf(game);
    if (!score || score.homeScore === score.awayScore) continue;
    wins[score.homeScore > score.awayScore ? game.homeSeasonTeamId : game.awaySeasonTeamId]++;
  }
  const winner = [higherSeed, lowerSeed].find((id) => wins[id] >= winsNeeded(bestOf)) ?? null;
  const loser = winner && (winner === higherSeed ? lowerSeed : higherSeed);
  return { round, bestOf, games, higherSeed, lowerSeed, wins, winner, loser };
};

/** The games a series may still need, after the ones that are sure to be played. */
export const gamesIfNeeded = ({
  bestOf,
  games,
  higherSeed,
  lowerSeed,
  winner,
}: PlayoffSeries): { number: number; home: string; away: string }[] => {
  if (winner) return [];
  return Array.from({ length: bestOf - games.length }, (_, i) => {
    const number = games.length + 1 + i;
    const [home, away] = isAtHigherSeed(number, bestOf)
      ? [higherSeed, lowerSeed]
      : [lowerSeed, higherSeed];
    return { number, home, away };
  });
};

/** Every series that has begun or is about to, in the order they are played. */
export function playoffSeriesOf(
  seasonGames: SeasonGameRecord[],
  { playoffFormat }: Pick<SeasonRules, "playoffFormat">,
): PlayoffSeries[] {
  return plansOf(playoffFormat).flatMap(
    ({ round, bestOf }) => seriesOf(seasonGames, round, bestOf) ?? [],
  );
}

/** How the final stands, or null as long as nobody has reached it. */
export const finalSeriesOf = (
  seasonGames: SeasonGameRecord[],
  rules: Pick<SeasonRules, "playoffFormat">,
): PlayoffSeries | null =>
  playoffSeriesOf(seasonGames, rules).find(({ round }) => round === "final") ?? null;

type Teams = Pick<SeasonTeamRecord, "id" | "customTeamId">[];
type SeasonOfPlayoffs = SeasonRules & Pick<SeasonRecord, "id" | "leagues" | "featureFlags">;

interface PlayoffInput {
  season: SeasonOfPlayoffs;
  games: SeasonGameRecord[];
  teams: Teams;
}

const idsOf = (rows: TeamStandingRow[]): string[] => rows.map(({ seasonTeamId }) => seasonTeamId);

/**
 * The teams of each league in the order they enter the playoffs: the winners of its divisions
 * first, and then the others by their record. A season without divisions is one league.
 */
export function playoffPlaces(
  season: Pick<SeasonRecord, "leagues" | "featureFlags" | "rulesetVersion">,
  games: SeasonGameRecord[],
  teams: Teams,
): string[][] {
  const { rulesetVersion } = season;
  const divisions = deriveDivisionStandings(season, teams, games);
  if (divisions.length === 0) {
    const ids = teams.map(({ id }) => id);
    return [idsOf(deriveStandings(games, ids, rulesetVersion))];
  }
  return season.leagues.map(({ id }) => {
    const tables = divisions
      .filter(({ division }) => division.leagueId === id)
      .map(({ rows }) => rows);
    const winners = tables.map(([first]) => first);
    const others = tables.flatMap(([, ...rest]) => rest);
    return [winners, others].flatMap((rows) => idsOf(rankTeams(rows, games, rulesetVersion)));
  });
}

/**
 * The playoff games that have to be added now: the sure games of a series once its teams are known,
 * and another one whenever those didn't settle it. Empty when there is nothing to add.
 */
export function playoffGamesToAdd({ season, games, teams }: PlayoffInput): SeasonGameRecord[] {
  const plans = plansOf(season.playoffFormat);
  const seeds = playoffSeedsOf(season);
  if (plans.length === 0 || teams.length < 2) return [];
  const regularGames = games.filter((game) => !isPlayoffGame(game));
  if (regularGames.length === 0) return [];
  if (regularGames.some(({ status }) => status !== "completed")) return [];

  const teamIds = teams.map(({ id }) => id);
  const records = countRecords(regularGames, teamIds);
  const places = playoffPlaces(season, regularGames, teams);
  const customTeamIdOf = (id: string) => teams.find((team) => team.id === id)?.customTeamId ?? id;
  const firstFreeDay = Math.max(...games.map(({ gameDay }) => gameDay)) + 1;
  const winnerOf = (round: PlayoffRound): string | null => {
    const plan = plans.find((one) => one.round === round);
    return (plan && seriesOf(games, round, plan.bestOf)?.winner) ?? null;
  };

  /** The higher seed first, or null while a series before it goes on. */
  const pairingOf = ({ stage, teams: sources }: SeriesPlan): string[] | null => {
    const isEarlierDone = plans.every((one) => one.stage >= stage || winnerOf(one.round));
    if (!isEarlierDone) return null;
    const [first, second] = sources.map((source) =>
      "winnerOf" in source ? winnerOf(source.winnerOf) : places[source.league ?? 0][source.place],
    );
    if (!first || !second) return null;
    if (!("winnerOf" in sources[0])) return [first, second];
    // Within a league its own order counts. The winner of a division is above every other team.
    // Two teams that never met are compared with each other alone.
    const order =
      places.find((ids) => ids.includes(first) && ids.includes(second)) ??
      idsOf(
        rankTeams(
          records.filter(({ seasonTeamId }) => [first, second].includes(seasonTeamId)),
          regularGames,
          season.rulesetVersion,
        ),
      );
    return [first, second].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  };

  const gamesOf = (plan: SeriesPlan): SeasonGameRecord[] => {
    const { round, bestOf } = plan;
    const series = seriesOf(games, round, bestOf);
    if (series?.winner) return [];
    const isGoingOn = series?.games.some(({ status }) => status !== "completed") ?? false;
    const lastNumber = series?.games.length ?? 0;
    // A series can't end before one team could have won enough.
    const count = Math.max(isGoingOn ? 0 : 1, winsNeeded(bestOf) - lastNumber);
    const pairing = series ? [series.higherSeed, series.lowerSeed] : pairingOf(plan);
    if (!pairing) return [];
    const [higherSeed, lowerSeed] = pairing;
    const firstDay = series?.games[0].gameDay ?? firstFreeDay;

    return Array.from({ length: count }, (_, i) => {
      const number = lastNumber + 1 + i;
      const gameDay = firstDay + number - 1;
      const [home, away] = isAtHigherSeed(number, bestOf)
        ? [higherSeed, lowerSeed]
        : [lowerSeed, higherSeed];
      return {
        id: playoffGameId(season.id, { round, number }),
        seasonId: season.id,
        gameDay,
        homeSeasonTeamId: home,
        awaySeasonTeamId: away,
        seriesId: `${season.id}:${round}`,
        status: "scheduled",
        boxscore: null,
        // Playoffs that began before seeds were drawn for them go on as they began. So does a
        // series that goes past its last game, because games of it were tied.
        derivedSeed:
          seeds?.[playoffSeedKey({ round, number })] ??
          deriveScheduledGameSeed({
            seasonId: season.id,
            seasonRoundIdx: gameDay,
            gameInSeriesIdx: number - 1,
            homeCustomTeamId: customTeamIdOf(home),
            awayCustomTeamId: customTeamIdOf(away),
          }),
        completedAt: null,
        claimedBy: null,
      };
    });
  };

  return plans.flatMap(gamesOf);
}

/**
 * A seed for every game the playoffs could need, or null unless they are starting right now. Store
 * them with the season before its first playoff game, so that each one is drawn only once.
 */
export function drawPlayoffSeeds(input: PlayoffInput, newSeed: () => string): PlayoffSeeds | null {
  const { season, games } = input;
  if (playoffSeedsOf(season) || games.some(isPlayoffGame)) return null;
  if (playoffGamesToAdd(input).length === 0) return null;
  return Object.fromEntries(
    plansOf(season.playoffFormat).flatMap(({ round, bestOf }) =>
      Array.from({ length: bestOf }, (_, i) => [
        playoffSeedKey({ round, number: i + 1 }),
        newSeed(),
      ]),
    ),
  );
}
