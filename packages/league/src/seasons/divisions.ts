import { fnv1a, seededRandom } from "../base";
import { shuffled } from "./evenHomeRounds";
import { countRecords, rankTeams } from "./standings";
import type {
  SeasonGameRecord,
  SeasonLeague,
  SeasonRecord,
  SeasonTeamRecord,
  TeamStandingRow,
} from "./types";

/** Teams of one league that meet each other most often. Kept in the season's `featureFlags`. */
export interface SeasonDivision {
  id: string;
  name: string;
  /** FK → SeasonRecord.leagues[].id */
  leagueId: string;
  /** Custom team ids, as in SeasonLeague. */
  teamIds: string[];
}

const LEAGUES = [
  { id: "league_east", name: "East League" },
  { id: "league_west", name: "West League" },
];
const DIVISIONS = [
  { id: "north", name: "North Division" },
  { id: "south", name: "South Division" },
];

/**
 * Draws teams into two leagues of two equal divisions. The same seed and order of teams always
 * give the same draw.
 */
export function drawDivisions(
  teamIds: string[],
  { masterSeed, dhEnabled }: { masterSeed: string; dhEnabled: boolean },
): { leagues: SeasonLeague[]; divisions: SeasonDivision[] } {
  const drawn = shuffled(teamIds, seededRandom(parseInt(fnv1a(`${masterSeed}:divisions`), 16)));
  const size = teamIds.length / (LEAGUES.length * DIVISIONS.length);
  if (!Number.isInteger(size)) {
    throw new Error(`${teamIds.length} teams can't be split into four equal divisions.`);
  }

  const divisions = LEAGUES.flatMap((league) =>
    DIVISIONS.map(({ id, name }) => ({
      id: `${league.id}_${id}`,
      name,
      leagueId: league.id,
      teamIds: drawn.splice(0, size),
    })),
  );
  const leagues = LEAGUES.map(({ id, name }) => ({
    id,
    name,
    dhEnabled,
    teamIds: divisions.filter(({ leagueId }) => leagueId === id).flatMap((d) => d.teamIds),
  }));
  return { leagues, divisions };
}

/** The divisions of a season, or none for a season that is one single table. */
export function divisionsOf({
  featureFlags,
}: Pick<SeasonRecord, "featureFlags">): SeasonDivision[] {
  const divisions = featureFlags?.divisions;
  return Array.isArray(divisions) ? (divisions as SeasonDivision[]) : [];
}

export interface DivisionStandings {
  division: SeasonDivision;
  leagueName: string;
  rows: TeamStandingRow[];
}

/**
 * The table of each division, league by league. The games against the other division count too,
 * but level teams are only compared with those of their own division.
 * Empty for a season without divisions.
 */
export function deriveDivisionStandings(
  season: Pick<SeasonRecord, "leagues" | "featureFlags" | "rulesetVersion">,
  seasonTeams: Pick<SeasonTeamRecord, "id" | "customTeamId">[],
  completedGames: SeasonGameRecord[],
): DivisionStandings[] {
  const records = countRecords(
    completedGames,
    seasonTeams.map(({ id }) => id),
  );
  const customTeamIds = new Map(seasonTeams.map(({ id, customTeamId }) => [id, customTeamId]));
  return divisionsOf(season).map((division) => ({
    division,
    leagueName: season.leagues.find(({ id }) => id === division.leagueId)?.name ?? "",
    rows: rankTeams(
      records.filter(({ seasonTeamId }) =>
        division.teamIds.includes(customTeamIds.get(seasonTeamId) ?? ""),
      ),
      completedGames,
      season.rulesetVersion,
    ),
  }));
}
