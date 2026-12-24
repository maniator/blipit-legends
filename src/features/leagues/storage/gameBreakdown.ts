/**
 * Reads everything that was saved about one finished league game, for its breakdown page.
 *
 * What exists depends on how old the game is:
 * - Games finished since 2026-12-22, skipped, watched or managed: the line score, hits, and a row
 *   for every batter and pitcher under the season game's id.
 * - Older watched and managed games: the score, and player rows under the id of that run.
 * - Older skipped games: only a score, which was drawn at random.
 * Nothing is filled in: what was not saved comes back as null or an empty list.
 */
import { type PlayoffGame, playoffGameOf } from "@blipit/league";
import type { OfficialScore } from "@feat/gameplay/context/gameStateTypes";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { findPitchersOfRecord, type PitchersOfRecord } from "@feat/leagues/utils/pitchersOfRecord";
import { playoffGameName } from "@feat/leagues/utils/playoffNames";
import { seasonTeamLogo } from "@feat/leagues/utils/seasonTeamLogo";
import { type SeasonTeamNames, seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import type { Fielder } from "@shared/utils/stats/errorsLine";

import type { BallgameDb } from "@storage/db";
import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  PitcherGameStatRecord,
  TeamRecord,
} from "@storage/types";

export interface TeamBreakdown {
  seasonTeamId: string;
  customTeamId: string;
  names: SeasonTeamNames;
  /** What its logo is drawn from. */
  logo: TeamWithLogo;
  runs: number;
  /** Null when hits were not saved with the game. */
  hits: number | null;
  /** Null when errors were not saved with the game. */
  errors: number | null;
  /** Who made each error. Empty when that was not saved for all of them. */
  errorsBy: Fielder[];
  /** In lineup order. Substitutes follow the one they came in for, or stand last if not known. */
  batters: BatterGameStatRecord[];
  /** Those of the batters who came in for another one. Empty when that was not saved. */
  substitutes: ReadonlySet<string>;
  /** In the order they pitched when that was saved, otherwise in roster order. */
  pitchers: PitcherGameStatRecord[];
  /**
   * Players whose season page counts this game. In older games some have none: their rows were
   * saved under the id of the run, or they joined the team after the season locked its roster.
   */
  playersWithSeasonPage: ReadonlySet<string>;
}

/** Why a game has less to show than its final score suggests. */
export type MissingPart =
  /** An older skipped game: its score was drawn at random and nobody played it. */
  | "never-played"
  /** One team no longer existed, so the other won 9-0. */
  | "forfeit"
  /** One or both rosters could not start the engine. */
  | "engine-failure"
  | "line-score"
  | "player-stats";

export interface GameBreakdown {
  gameDay: number;
  /** Null for a game of the regular season. */
  playoffGame: (PlayoffGame & { name: string }) | null;
  innings: number | null;
  /** Runs in each inning. A pair, like every pair here, is [away, home]. */
  lineScore: [number[], number[]] | null;
  teams: [TeamBreakdown, TeamBreakdown];
  pitchersOfRecord: PitchersOfRecord | null;
  missing: MissingPart[];
}

interface SavedBoxscore {
  homeScore: number;
  awayScore: number;
  innings?: number;
  lineScore?: [number[], number[]];
  hits?: [number, number];
  pitchers?: [string[], string[]];
  officialScore?: OfficialScore;
  battingOrder?: [string[][], string[][]];
  errorsBy?: [string[], string[]];
  engineFailure?: "unplayable-roster";
}

/** The final score of a finished game, or null while there is none. */
export const finalScoreOf = ({
  status,
  boxscore,
}: Pick<SeasonGameRecord, "status" | "boxscore">): SavedBoxscore | null =>
  status === "completed" &&
  typeof boxscore?.homeScore === "number" &&
  typeof boxscore.awayScore === "number"
    ? (boxscore as unknown as SavedBoxscore)
    : null;

/** As the official scorer decided, or worked out for games that have no such decision. */
const pitchersOfRecordIn = (
  { officialScore }: SavedBoxscore,
  lineScore: GameBreakdown["lineScore"],
  [away, home]: GameBreakdown["teams"],
): PitchersOfRecord | null => {
  if (officialScore) return { winnerId: officialScore.winnerId, loserId: officialScore.loserId };
  return lineScore && findPitchersOfRecord({ lineScore, pitchers: [away.pitchers, home.pitchers] });
};

/** Puts rows in the order of `playerIds`. Players who aren't listed come last. */
const inOrderOf = <Row extends { playerId: string }>(rows: Row[], playerIds: string[]): Row[] => {
  const rank = new Map([...playerIds].reverse().map((id, i) => [id, playerIds.length - 1 - i]));
  const rankOf = ({ playerId }: Row) => rank.get(playerId) ?? playerIds.length;
  return [...rows].sort((a, b) => rankOf(a) - rankOf(b));
};

const playerIdsOf = ({ rosterSnapshot }: SeasonTeamRecord, group: string): string[] => {
  const players = rosterSnapshot[group];
  return Array.isArray(players) ? players.map((player: { id: string }) => player.id) : [];
};

/** The names a season's teams were locked with. A fielder may have neither batted nor pitched. */
const playerNamesOf = ({ rosterSnapshot }: SeasonTeamRecord) =>
  new Map(
    ["lineup", "bench", "pitchers"].flatMap((group) => {
      const players = rosterSnapshot[group];
      return Array.isArray(players)
        ? players.map(({ id, name }: { id: string; name: string }) => [id, name] as const)
        : [];
    }),
  );

/** The saved run of a game: under its own id, or, before 2026-12-22, under the id of that run. */
async function findCompletedGame(
  db: BallgameDb,
  game: SeasonGameRecord,
  [away, home]: [SeasonTeamRecord, SeasonTeamRecord],
  { awayScore, homeScore }: SavedBoxscore,
): Promise<CompletedGameRecord | null> {
  const ownRun = await db.completedGames.findOne(game.id).exec();
  if (ownRun) return ownRun.toJSON() as CompletedGameRecord;
  const sameTeams = await db.completedGames
    .find({ selector: { homeTeamId: home.customTeamId, awayTeamId: away.customTeamId } })
    .exec();
  const olderRun = sameTeams.find(
    (run) =>
      run.seed === game.derivedSeed && run.homeScore === homeScore && run.awayScore === awayScore,
  );
  return olderRun ? (olderRun.toJSON() as CompletedGameRecord) : null;
}

/** Older runs counted the inning after the last out, which was never played, if the visitors won. */
const inningsOfOlderRun = ({ innings, homeScore, awayScore }: CompletedGameRecord): number =>
  awayScore > homeScore ? innings - 1 : innings;

/** @returns Null when the game doesn't exist or isn't finished. */
export async function loadGameBreakdown(
  db: BallgameDb,
  seasonGameId: string,
): Promise<GameBreakdown | null> {
  const gameDoc = await db.seasonGames.findOne(seasonGameId).exec();
  const game = gameDoc?.toJSON() as SeasonGameRecord | undefined;
  const saved = game && finalScoreOf(game);
  if (!game || !saved) return null;

  const teamDocs = await db.seasonTeams
    .findByIds([game.awaySeasonTeamId, game.homeSeasonTeamId])
    .exec();
  const away = teamDocs.get(game.awaySeasonTeamId)?.toJSON() as SeasonTeamRecord | undefined;
  const home = teamDocs.get(game.homeSeasonTeamId)?.toJSON() as SeasonTeamRecord | undefined;
  if (!away || !home) return null;

  const season = (await db.seasons.findOne(game.seasonId).exec())?.toJSON();
  const playoffGame = playoffGameOf(game);

  const run =
    saved.engineFailure === "unplayable-roster"
      ? null
      : await findCompletedGame(db, game, [away, home], saved);
  const runId = run?.id ?? game.id;
  const rowsOfRun = { selector: { gameId: runId } };
  const [savedTeams, batterDocs, pitcherDocs] = await Promise.all([
    db.teams.findByIds([away.customTeamId, home.customTeamId]).exec(),
    db.batterGameStats.find(rowsOfRun).exec(),
    db.pitcherGameStats.find(rowsOfRun).exec(),
  ]);
  const batters = batterDocs.map((doc) => doc.toJSON() as BatterGameStatRecord);
  const pitchers = pitcherDocs.map((doc) => doc.toJSON() as PitcherGameStatRecord);

  const breakDown = (team: SeasonTeamRecord, side: 0 | 1): TeamBreakdown => {
    const isOurs = ({ teamId }: { teamId: string }) => teamId === team.customTeamId;
    const names = playerNamesOf(team);
    for (const { playerId, nameAtGameTime } of [...batters, ...pitchers].filter(isOurs)) {
      names.set(playerId, nameAtGameTime);
    }
    const errors = saved.officialScore?.errors[side] ?? null;
    const errorsBy = (saved.errorsBy?.[side] ?? []).flatMap((playerId) => {
      const name = names.get(playerId);
      return name ? [{ playerId, name }] : [];
    });
    return {
      seasonTeamId: team.id,
      customTeamId: team.customTeamId,
      names: seasonTeamNames(team),
      logo:
        (savedTeams.get(team.customTeamId)?.toJSON() as TeamRecord | undefined) ??
        seasonTeamLogo(team),
      runs: side === 0 ? saved.awayScore : saved.homeScore,
      hits: saved.hits?.[side] ?? null,
      errors,
      // A game that moved from the old engine halfway may know only some of them.
      errorsBy: errorsBy.length === errors ? errorsBy : [],
      batters: inOrderOf(batters.filter(isOurs), [
        ...(saved.battingOrder?.[side].flat() ?? []),
        ...playerIdsOf(team, "lineup"),
        ...playerIdsOf(team, "bench"),
      ]),
      substitutes: new Set(saved.battingOrder?.[side].flatMap((slot) => slot.slice(1))),
      pitchers: inOrderOf(
        pitchers.filter(isOurs),
        saved.pitchers?.[side] ?? playerIdsOf(team, "pitchers"),
      ),
      playersWithSeasonPage: new Set(
        runId === game.id
          ? ["lineup", "bench", "pitchers"].flatMap((group) => playerIdsOf(team, group))
          : [],
      ),
    };
  };
  const teams: GameBreakdown["teams"] = [breakDown(away, 0), breakDown(home, 1)];

  const isEngineFailure = saved.engineFailure === "unplayable-roster";
  const isForfeit = !isEngineFailure && saved.lineScore?.[0].length === 0;
  const lineScore = saved.lineScore && !isForfeit && !isEngineFailure ? saved.lineScore : null;
  const hasStats = teams.every((team) => team.batters.length > 0 && team.pitchers.length > 0);
  // Before skipped games were played, they left a run without a random number position.
  const wasNeverPlayed =
    !isForfeit && !isEngineFailure && !lineScore && !hasStats && run?.rngState === null;

  const missing: MissingPart[] = [];
  if (isEngineFailure) missing.push("engine-failure");
  else if (isForfeit) missing.push("forfeit");
  else if (wasNeverPlayed) missing.push("never-played");
  else {
    if (!lineScore) missing.push("line-score");
    if (!hasStats) missing.push("player-stats");
  }

  return {
    gameDay: game.gameDay,
    playoffGame: playoffGame && {
      ...playoffGame,
      name: playoffGameName({ leagues: season?.leagues ?? [] }, playoffGame),
    },
    innings:
      isForfeit || isEngineFailure || wasNeverPlayed
        ? null
        : (saved.innings ?? (run ? inningsOfOlderRun(run) : null)),
    lineScore,
    teams,
    pitchersOfRecord: hasStats ? pitchersOfRecordIn(saved, lineScore, teams) : null,
    missing,
  };
}
