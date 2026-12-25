import type { CompletedGameRecord } from "../stats";
import { finalScoreOf } from "./finalScore";
import { isPlayoffGame } from "./playoffGames";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "./types";

/**
 * What a game was for. Every game is exactly one of these, so that the parts of a career always add
 * up to the whole.
 */
export type GameKind = "season" | "playoffs" | "exhibition";

export interface TeamGame {
  /** The id its stat lines were saved under. */
  id: string;
  kind: GameKind;
  /** Null for an exhibition, and for a league game whose season isn't stored any more. */
  seasonId: string | null;
  /** From 0 up. Null when it isn't a game of a stored season. */
  gameDay: number | null;
  playedAt: number;
  runsFor: number;
  runsAgainst: number;
  /** The other team didn't exist any more, or this one: nobody played, so nobody has stats. */
  isForfeit: boolean;
  /** Pitchers who got the win and the loss. Null when that wasn't saved with the game. */
  decision: { winnerId: string; loserId: string } | null;
  /** As the schedule has it. Null when it isn't a game of a stored season. */
  boxscore: SeasonGameRecord["boxscore"] | null;
}

export interface StoredGames {
  /** Every finished game of the team, of any kind. */
  completedGames: CompletedGameRecord[];
  /** The seasons the team was in, with the team's own entries and games. */
  seasons: Pick<SeasonRecord, "id">[];
  seasonTeams: Pick<SeasonTeamRecord, "id" | "seasonId" | "customTeamId">[];
  seasonGames: SeasonGameRecord[];
}

/** What a season gets added to its id, before a random part, each time it is imported again. */
const COPY_MARK = "-imported-";
const isCopy = (seasonId: string): boolean => seasonId.includes(COPY_MARK);
const originalOf = (seasonId: string): string => seasonId.split(COPY_MARK, 1)[0];
/** A saved game that was played on after its league game was over. It counts for no season. */
const isPlayedCopy = (id: string): boolean => id.startsWith("copy:");
/** A league game: one from the schedule, or one of the playoffs. Exhibitions have other ids. */
export const isLeagueGameId = (id: string): boolean =>
  !isPlayedCopy(id) && (id.startsWith("sg_") || isPlayoffGame({ id }));

const runKey = (seed: string, homeScore: number, awayScore: number): string =>
  JSON.stringify([seed, homeScore, awayScore]);

/** What a game is that no stored season knows. */
const kindOfUnknownGame = (id: string): GameKind => {
  if (!isLeagueGameId(id)) return "exhibition";
  return isPlayoffGame({ id }) ? "playoffs" : "season";
};

const decisionOf = ({ boxscore }: SeasonGameRecord): TeamGame["decision"] => {
  const { winnerId, loserId } =
    (boxscore?.officialScore as Partial<NonNullable<TeamGame["decision"]>> | undefined) ?? {};
  return typeof winnerId === "string" && typeof loserId === "string" ? { winnerId, loserId } : null;
};

/**
 * Every game of one team that counts, oldest first, each once.
 *
 * League games come from the schedule, as the standings do, and not from the career history, which
 * has no forfeits. Left out are games of a season that have no result there, and the games that a
 * season has a second time because it was imported again.
 */
export function teamGames(teamId: string, stored: StoredGames): TeamGame[] {
  const seasonIds = new Set(stored.seasons.map(({ id }) => id));
  const seasonTeams = new Map(
    stored.seasonTeams
      .filter(({ seasonId, customTeamId }) => seasonIds.has(seasonId) && customTeamId === teamId)
      .map(({ id, seasonId }) => [id, seasonId]),
  );
  const runs = stored.completedGames.filter(
    ({ homeTeamId, awayTeamId }) => homeTeamId === teamId || awayTeamId === teamId,
  );
  const runById = new Map(runs.map((run) => [run.id, run]));
  // Before 2026-12-22 a league game that was watched was saved under an id of its own.
  const runByResult = new Map(
    runs
      .filter(({ id }) => !isLeagueGameId(id))
      .map((run) => [runKey(run.seed, run.homeScore, run.awayScore), run]),
  );

  const scheduled = stored.seasonGames.filter(
    ({ homeSeasonTeamId, awaySeasonTeamId }) =>
      seasonTeams.has(homeSeasonTeamId) || seasonTeams.has(awaySeasonTeamId),
  );
  const resultOf = (game: SeasonGameRecord): string | null => {
    const score = finalScoreOf(game);
    return score && runKey(game.derivedSeed, score.homeScore, score.awayScore);
  };
  // By season: two seasons from the same seed have the same games, and both count.
  const gameOfOriginal = (game: SeasonGameRecord) =>
    JSON.stringify([originalOf(game.seasonId), resultOf(game)]);
  const originals = new Set(
    scheduled.filter(({ seasonId }) => !isCopy(seasonId)).map(gameOfOriginal),
  );

  const league = scheduled.flatMap((game): TeamGame[] => {
    const score = finalScoreOf(game);
    if (!score) return [];
    const result = resultOf(game)!;
    if (isCopy(game.seasonId) && originals.has(gameOfOriginal(game))) return [];
    const isHome = seasonTeams.has(game.homeSeasonTeamId);
    const run = runById.get(game.id) ?? runByResult.get(result);
    const lineScore = game.boxscore?.lineScore as number[][] | undefined;
    return [
      {
        id: run?.id ?? game.id,
        kind: isPlayoffGame(game) ? "playoffs" : "season",
        seasonId: game.seasonId,
        gameDay: game.gameDay,
        playedAt: run?.playedAt ?? game.completedAt ?? 0,
        runsFor: isHome ? score.homeScore : score.awayScore,
        runsAgainst: isHome ? score.awayScore : score.homeScore,
        isForfeit: lineScore?.[0]?.length === 0,
        decision: decisionOf(game),
        boxscore: game.boxscore ?? null,
      },
    ];
  });

  const known = new Set([...league, ...scheduled].map(({ id }) => id));
  const others = [...runById.values()]
    .filter(({ id }) => !known.has(id))
    .map((run): TeamGame => {
      const isHome = run.homeTeamId === teamId;
      return {
        id: run.id,
        kind: kindOfUnknownGame(run.id),
        seasonId: null,
        gameDay: null,
        playedAt: run.playedAt,
        runsFor: isHome ? run.homeScore : run.awayScore,
        runsAgainst: isHome ? run.awayScore : run.homeScore,
        isForfeit: false,
        decision: null,
        boxscore: null,
      };
    });

  return [...league, ...others].sort(
    (a, b) =>
      a.playedAt - b.playedAt || (a.gameDay ?? 0) - (b.gameDay ?? 0) || (a.id < b.id ? -1 : 1),
  );
}
