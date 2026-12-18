import { populateRoster } from "@feat/customTeams/storage/customTeamRosterPersistence";
import type { GeneratedLeagueTeam } from "@feat/league/autogen/generateLeagueTeams";
import { generateSchedule } from "@feat/league/schedule/generateSchedule";

import type { BallgameDb } from "@storage/db";
import { generateSeasonId, generateSeasonTeamId } from "@storage/generateId";

import type {
  SeasonGameRecord,
  SeasonLeague,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
} from "./types";

/** Monotonic ruleset version applied to all new seasons. */
export const RULESET_VERSION = 1;

export interface CreateSeasonInput {
  name: string;
  masterSeed: string;
  preset: "mini";
  seasonLength: "sprint";
  leagues: SeasonLeague[];
  /** New rosters to insert in this attempt. Their IDs must be in leagues[].teamIds. */
  generatedTeams?: readonly GeneratedLeagueTeam[];
  /** The custom team ID the user will manage. Null means observer mode. */
  userCustomTeamId?: string | null;
}

/** Build all rows before enrolling any team or publishing an active season. */
export async function buildSeason(db: BallgameDb, input: CreateSeasonInput) {
  const { name, masterSeed, preset, seasonLength, leagues, userCustomTeamId } = input;
  if (preset !== "mini" || seasonLength !== "sprint") {
    throw new Error(
      `[leagueStore] Unsupported preset/seasonLength combination: ${preset}/${seasonLength}`,
    );
  }

  const seasonId = generateSeasonId();
  const season: SeasonRecord = {
    id: seasonId,
    name,
    status: "active",
    createdAt: Date.now(),
    completedAt: null,
    preset,
    seasonLength,
    masterSeed,
    leagues,
    currentGameDay: 0,
    rulesetVersion: RULESET_VERSION,
    userCustomTeamId: userCustomTeamId ?? null,
  };
  const teams: SeasonTeamRecord[] = [];
  const games: SeasonGameRecord[] = [];
  const playerStates: SeasonPlayerStateRecord[] = [];
  const seasonTeamIdByCustomTeamId: Record<string, string> = {};

  for (const league of leagues) {
    for (const customTeamId of league.teamIds) {
      const teamDoc = await db.teams.findOne(customTeamId).exec();
      if (!teamDoc) throw new Error(`Team ${customTeamId} is no longer available.`);
      const { id, name, abbreviation, city, nickname, slug, roster } = await populateRoster(
        db,
        teamDoc.toMutableJSON(),
      );
      const seasonTeamId = generateSeasonTeamId();
      seasonTeamIdByCustomTeamId[customTeamId] = seasonTeamId;
      teams.push({
        id: seasonTeamId,
        seasonId,
        leagueId: league.id,
        customTeamId,
        rosterSnapshot: {
          id,
          name,
          abbreviation,
          city,
          nickname,
          slug,
          lineup: roster.lineup,
          bench: roster.bench ?? [],
          pitchers: roster.pitchers,
        },
        wins: 0,
        losses: 0,
        ties: 0,
        runDifferential: 0,
      });

      // Initialize every pitcher so fatigue and rotations start on opening day.
      for (const pitcher of roster.pitchers) {
        playerStates.push({
          id: `${seasonId}:${seasonTeamId}:${pitcher.id}`,
          seasonId,
          seasonTeamId,
          playerId: pitcher.id,
          pitcherDaysRest: 3,
          pitcherAvailability: 1.0,
          pitcherStartsThisSeason: 0,
        });
      }
    }
  }

  for (const league of leagues) {
    if (league.teamIds.length < 2) continue;
    const schedule = generateSchedule({
      masterSeed,
      teamIds: league.teamIds,
      // Mini sprint: one two-game series against each of seven opponents.
      gamesPerTeam: 14,
      seriesLength: 2,
      seasonId,
      seasonTeamIdByCustomTeamId,
    });
    games.push(...schedule.games.map((game) => ({ ...game, claimedBy: null })));
  }

  return { season, teams, games, playerStates };
}
