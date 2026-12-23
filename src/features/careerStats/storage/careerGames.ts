/** Reads which games a team played and what each was for: a season, its playoffs, or an exhibition. */
import { type TeamGame, teamGames } from "@blipit/league";
import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";

import { type BallgameDb, getDb } from "@storage/db";
import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  PitcherGameStatRecord,
} from "@storage/types";

export interface CareerGames {
  seasons: SeasonRecord[];
  /** The teams' own entries in those seasons. */
  seasonTeams: SeasonTeamRecord[];
  /** By team id, oldest first. */
  gamesOf: ReadonlyMap<string, TeamGame[]>;
}

export interface StatLines {
  batting: BatterGameStatRecord[];
  pitching: PitcherGameStatRecord[];
}

const plain = <T>(docs: { toJSON: () => unknown }[]): T[] => docs.map((doc) => doc.toJSON() as T);

export async function loadCareerGames(teamIds: string[], db?: BallgameDb): Promise<CareerGames> {
  const { completedGames, seasons, seasonTeams, seasonGames } = db ?? (await getDb());
  const [homeRuns, awayRuns, entries] = await Promise.all([
    completedGames.find({ selector: { homeTeamId: { $in: teamIds } } }).exec(),
    completedGames.find({ selector: { awayTeamId: { $in: teamIds } } }).exec(),
    seasonTeams.find({ selector: { customTeamId: { $in: teamIds } } }).exec(),
  ]);
  const teams = plain<SeasonTeamRecord>(entries);
  const seasonIds = [...new Set(teams.map(({ seasonId }) => seasonId))];
  const [seasonDocs, gameDocs] = await Promise.all([
    seasons.findByIds(seasonIds).exec(),
    seasonGames.find({ selector: { seasonId: { $in: seasonIds } } }).exec(),
  ]);
  const stored = {
    completedGames: plain<CompletedGameRecord>([...homeRuns, ...awayRuns]),
    seasons: plain<SeasonRecord>([...seasonDocs.values()]),
    seasonTeams: teams,
    seasonGames: plain<SeasonGameRecord>(gameDocs),
  };
  return {
    seasons: stored.seasons,
    seasonTeams: teams,
    gamesOf: new Map(teamIds.map((id) => [id, teamGames(id, stored)])),
  };
}

/** Every saved stat line of a team, of everyone who played for it. */
export async function loadTeamLines(teamId: string): Promise<StatLines> {
  const db = await getDb();
  const ofTeam = { selector: { teamId } };
  const [batting, pitching] = await Promise.all([
    db.batterGameStats.find(ofTeam).exec(),
    db.pitcherGameStats.find(ofTeam).exec(),
  ]);
  return { batting: plain(batting), pitching: plain(pitching) };
}
