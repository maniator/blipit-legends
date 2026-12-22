/**
 * The playoffs after a regular season: a final between the top two, or semifinals between the top
 * four and then a final.
 *
 * Their games are ordinary season games with an id of their own, so that everything that plays,
 * saves or shows a league game works for them too. They never count in the standings.
 */
import { finalScoreOf } from "./finalScore";
import { isPlayoffGame, playoffGameId, playoffGameOf, type PlayoffRound } from "./playoffGames";
import { deriveScheduledGameSeed } from "./scheduledGameSeed";
import { deriveStandings } from "./standings";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "./types";

/** The `playoffFormat` of a season. Older seasons have none: the best record wins the title. */
export const FINAL_FORMAT = "final";
export const FOUR_TEAM_FORMAT = "four-teams";

type BestOf = 3 | 5;

/** The series of each format, in the order they are played, with their longest length. */
const SERIES: Record<string, Partial<Record<PlayoffRound, BestOf>>> = {
  [FINAL_FORMAT]: { final: 3 },
  [FOUR_TEAM_FORMAT]: { semi1: 3, semi2: 3, final: 5 },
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
  if (leagues.length !== 1) return null;
  const teamCount = leagues[0].teamIds.length;
  if (wanted === FOUR_TEAM_FORMAT && teamCount >= MIN_TEAMS_FOR_FOUR_TEAM_PLAYOFF) return wanted;
  return teamCount >= MIN_TEAMS_FOR_FINAL ? FINAL_FORMAT : null;
};

const seriesOfFormat = (playoffFormat: string | null | undefined) =>
  playoffFormat ? (SERIES[playoffFormat] ?? null) : null;

export const hasPlayoffs = ({ playoffFormat }: Pick<SeasonRules, "playoffFormat">): boolean =>
  seriesOfFormat(playoffFormat) !== null;

/** Whether four teams play for the title, and not two. */
export const hasSemifinals = ({ playoffFormat }: Pick<SeasonRules, "playoffFormat">): boolean =>
  seriesOfFormat(playoffFormat)?.semi1 !== undefined;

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

/** Whether the higher seed hosts: games 1 and 3 of three, or 1, 2 and 5 of five. */
const isAtHigherSeed = (number: number, bestOf: BestOf): boolean =>
  bestOf === 5 ? number !== 3 && number !== 4 : number % 2 === 1;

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
  const lengths = Object.entries(seriesOfFormat(playoffFormat) ?? {});
  return lengths.flatMap(
    ([round, bestOf]) => seriesOf(seasonGames, round as PlayoffRound, bestOf) ?? [],
  );
}

/** How the final stands, or null as long as nobody has reached it. */
export const finalSeriesOf = (
  seasonGames: SeasonGameRecord[],
  rules: Pick<SeasonRules, "playoffFormat">,
): PlayoffSeries | null =>
  playoffSeriesOf(seasonGames, rules).find(({ round }) => round === "final") ?? null;

interface PlayoffInput {
  season: SeasonRules & Pick<SeasonRecord, "id">;
  games: SeasonGameRecord[];
  teams: Pick<SeasonTeamRecord, "id" | "customTeamId">[];
}

/**
 * The playoff games that have to be added now: the sure games of a series once its teams are known,
 * and another one whenever those didn't settle it. Empty when there is nothing to add.
 */
export function playoffGamesToAdd({ season, games, teams }: PlayoffInput): SeasonGameRecord[] {
  const lengths = seriesOfFormat(season.playoffFormat);
  if (!lengths || teams.length < 2) return [];
  const regularGames = games.filter((game) => !isPlayoffGame(game));
  if (regularGames.length === 0) return [];
  if (regularGames.some(({ status }) => status !== "completed")) return [];

  const places = deriveStandings(
    regularGames,
    teams.map(({ id }) => id),
    season.rulesetVersion,
  ).map(({ seasonTeamId }) => seasonTeamId);
  const customTeamIdOf = (id: string) => teams.find((team) => team.id === id)?.customTeamId ?? id;
  const firstFreeDay = Math.max(...games.map(({ gameDay }) => gameDay)) + 1;
  const winnerOf = (round: "semi1" | "semi2") =>
    seriesOf(games, round, lengths[round] ?? 3)?.winner ?? null;

  /** The higher seed first, or null while a team is still to be decided. */
  const pairingOf = (round: PlayoffRound): [string, string] | null => {
    if (round === "semi1") return [places[0], places[3]];
    if (round === "semi2") return [places[1], places[2]];
    if (!lengths.semi1) return [places[0], places[1]];
    const winners = [winnerOf("semi1"), winnerOf("semi2")].filter((id) => id !== null);
    if (winners.length < 2) return null;
    winners.sort((a, b) => places.indexOf(a) - places.indexOf(b));
    return [winners[0], winners[1]];
  };

  const gamesOf = (round: PlayoffRound, bestOf: BestOf): SeasonGameRecord[] => {
    const series = seriesOf(games, round, bestOf);
    if (series?.winner) return [];
    const isGoingOn = series?.games.some(({ status }) => status !== "completed") ?? false;
    const lastNumber = series?.games.length ?? 0;
    // A series can't end before one team could have won enough.
    const count = Math.max(isGoingOn ? 0 : 1, winsNeeded(bestOf) - lastNumber);
    const pairing = series ? [series.higherSeed, series.lowerSeed] : pairingOf(round);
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
        // The day is past every round of the regular season, and no two games that day have the
        // same teams, so no other game has this seed.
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
  };

  return Object.entries(lengths).flatMap(([round, bestOf]) =>
    gamesOf(round as PlayoffRound, bestOf),
  );
}
