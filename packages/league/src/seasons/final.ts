/**
 * The final: a best of three between the top two of the standings, after the regular season.
 *
 * Its games are ordinary season games with an id of their own, so that everything that plays,
 * saves or shows a league game works for them too. They never count in the standings.
 */
import { finalGameId, finalGameNumber, isFinalGame } from "./finalGames";
import { finalScoreOf } from "./finalScore";
import { deriveScheduledGameSeed } from "./scheduledGameSeed";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "./types";

/** The `playoffFormat` of a season that ends in a final. Older seasons have none. */
export const FINAL_FORMAT = "final";

const WINS_TO_TAKE_IT = 2;

/** With fewer teams, the season would decide next to nothing. */
const MIN_TEAMS_FOR_FINAL = 4;

/** What a season says about how it is decided. */
export type SeasonRules = Pick<SeasonRecord, "rulesetVersion" | "playoffFormat">;

/** How a new season with these leagues ends. Null means that the best record wins the title. */
export const playoffFormatFor = (leagues: { teamIds: string[] }[]): string | null =>
  leagues.length === 1 && leagues[0].teamIds.length >= MIN_TEAMS_FOR_FINAL ? FINAL_FORMAT : null;

export interface FinalSeries {
  /** In the order they are played. The last one may not have been played yet. */
  games: SeasonGameRecord[];
  /** Season team ids. First place hosts the first game. */
  firstPlace: string;
  secondPlace: string;
  /** Games won, by season team id. */
  wins: Record<string, number>;
  winner: string | null;
  loser: string | null;
}

/** How the final stands, or null as long as the regular season isn't over. */
export function finalSeriesOf(seasonGames: SeasonGameRecord[]): FinalSeries | null {
  const games = seasonGames
    .filter(isFinalGame)
    .sort((a, b) => finalGameNumber(a)! - finalGameNumber(b)!);
  if (games.length === 0) return null;

  const [opener] = games;
  const { homeSeasonTeamId: firstPlace, awaySeasonTeamId: secondPlace } = opener;

  const wins = { [firstPlace]: 0, [secondPlace]: 0 };
  for (const game of games) {
    const score = finalScoreOf(game);
    if (!score || score.homeScore === score.awayScore) continue;
    wins[score.homeScore > score.awayScore ? game.homeSeasonTeamId : game.awaySeasonTeamId]++;
  }
  const winner = [firstPlace, secondPlace].find((id) => wins[id] >= WINS_TO_TAKE_IT) ?? null;
  const loser = winner && (winner === firstPlace ? secondPlace : firstPlace);
  return { games, firstPlace, secondPlace, wins, winner, loser };
}

interface FinalInput {
  season: SeasonRules & Pick<SeasonRecord, "id">;
  games: SeasonGameRecord[];
  teams: Pick<SeasonTeamRecord, "id" | "customTeamId">[];
}

/**
 * The games of the final that have to be added now: the first two once the regular season is over,
 * and another one when those didn't settle it. Empty when there is nothing to add.
 */
export function gamesToAddToFinal({ season, games, teams }: FinalInput): SeasonGameRecord[] {
  if (season.playoffFormat !== FINAL_FORMAT || teams.length < 2) return [];
  if (games.length === 0 || games.some(({ status }) => status !== "completed")) return [];

  const series = finalSeriesOf(games);
  if (series?.winner) return [];
  const [firstPlace, secondPlace] = series
    ? [series.firstPlace, series.secondPlace]
    : deriveStandings(
        games,
        teams.map(({ id }) => id),
        season.rulesetVersion,
      ).map(({ seasonTeamId }) => seasonTeamId);

  const customTeamIdOf = (id: string) => teams.find((team) => team.id === id)?.customTeamId ?? id;
  const firstFreeDay = Math.max(...games.map(({ gameDay }) => gameDay)) + 1;
  const lastNumber = series ? finalGameNumber(series.games.at(-1)!)! : 0;
  const count = Math.max(1, WINS_TO_TAKE_IT - lastNumber);

  return Array.from({ length: count }, (_, i) => {
    const number = lastNumber + 1 + i;
    const gameDay = firstFreeDay + i;
    const [home, away] = number % 2 === 1 ? [firstPlace, secondPlace] : [secondPlace, firstPlace];
    return {
      id: finalGameId(season.id, number),
      seasonId: season.id,
      gameDay,
      homeSeasonTeamId: home,
      awaySeasonTeamId: away,
      seriesId: `${season.id}:final`,
      status: "scheduled",
      boxscore: null,
      // The day is past every round of the regular season, so no other game has this seed.
      derivedSeed: deriveScheduledGameSeed({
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
}
