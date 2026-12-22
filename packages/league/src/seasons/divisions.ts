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

/** What the player chose for a season with divisions. */
export interface DivisionSetup {
  /**
   * The teams, by their place in the season's list of teams, one division after the other. Null
   * leaves them as the season's seed draws them.
   */
  order: number[] | null;
  /** Names by the id of the league or division. One that is missing or empty gets the usual name. */
  names: Record<string, string>;
}

/** Keeps the headings of the standings short enough for a phone. */
export const DIVISION_NAME_MAX_LENGTH = 24;

const LEAGUES = [
  { id: "league_east", name: "East League" },
  { id: "league_west", name: "West League" },
];
const DIVISIONS = [
  { id: "north", name: "North Division" },
  { id: "south", name: "South Division" },
];

/** Draws the places of `count` teams, for `DivisionSetup.order`. A seed always draws the same. */
export function drawDivisionOrder(count: number, seed: string): number[] {
  const places = Array.from({ length: count }, (_, i) => i);
  return shuffled(places, seededRandom(parseInt(fnv1a(`${seed}:divisions`), 16)));
}

/**
 * Puts teams into two leagues of two equal divisions, as the player set them up or else as the seed
 * draws them. The same input always gives the same divisions.
 *
 * @throws When the teams can't be split equally, or `setup.order` doesn't hold each of them once.
 */
export function drawDivisions(
  teamIds: string[],
  {
    masterSeed,
    dhEnabled,
    setup,
  }: { masterSeed: string; dhEnabled: boolean; setup?: DivisionSetup },
): { leagues: SeasonLeague[]; divisions: SeasonDivision[] } {
  const order = setup?.order ?? drawDivisionOrder(teamIds.length, masterSeed);
  if (order.length !== teamIds.length || teamIds.some((_, place) => !order.includes(place))) {
    throw new Error("Every team must be in exactly one division.");
  }
  const drawn = order.map((place) => teamIds[place]);
  // Spaces that a page doesn't show would let two names look the same.
  const nameOf = (id: string, usual: string) =>
    setup?.names[id]?.trim().replace(/\s+/g, " ") || usual;
  const size = teamIds.length / (LEAGUES.length * DIVISIONS.length);
  if (!Number.isInteger(size)) {
    throw new Error(`${teamIds.length} teams can't be split into four equal divisions.`);
  }

  const divisions = LEAGUES.flatMap((league) =>
    DIVISIONS.map(({ id, name }) => ({
      id: `${league.id}_${id}`,
      name: nameOf(`${league.id}_${id}`, name),
      leagueId: league.id,
      teamIds: drawn.splice(0, size),
    })),
  );
  const leagues = LEAGUES.map(({ id, name }) => ({
    id,
    name: nameOf(id, name),
    dhEnabled,
    teamIds: divisions.filter(({ leagueId }) => leagueId === id).flatMap((d) => d.teamIds),
  }));
  return { leagues, divisions };
}

/**
 * Says which name is used twice, or null when every name can be told apart. Divisions of different
 * leagues may share a name, as both leagues have a North Division to begin with.
 */
export function sharedNameReason({
  leagues,
  divisions,
}: {
  leagues: Pick<SeasonLeague, "id" | "name">[];
  divisions: Pick<SeasonDivision, "leagueId" | "name">[];
}): string | null {
  const repeated = (named: { name: string }[]) => {
    const names = named.map(({ name }) => name.toLowerCase());
    return named.find(({ name }, i) => names.indexOf(name.toLowerCase()) !== i)?.name;
  };
  const league = repeated(leagues);
  if (league !== undefined) return `Two leagues can't both be called "${league}".`;
  for (const { id, name } of leagues) {
    const division = repeated(divisions.filter(({ leagueId }) => leagueId === id));
    if (division !== undefined) {
      return `Two divisions of "${name}" can't both be called "${division}".`;
    }
  }
  return null;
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
