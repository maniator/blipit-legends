import {
  type GeneratedLeagueTeam,
  generateLeagueTeams,
  type GenerateLeagueTeamsOptions,
} from "@feat/league/autogen/generateLeagueTeams";

import { generateTeamId } from "@storage/generateId";

/** What the teams of a new season follow from. The same recipe always gives the same teams. */
export type SeasonTeamsRecipe = Pick<
  GenerateLeagueTeamsOptions,
  "count" | "theme" | "parity" | "masterSeed" | "autogenSubSeed" | "version"
>;

/** Generates teams for a new season. Only their ids differ from one call to the next. */
export const generateSeasonTeams = (recipe: SeasonTeamsRecipe): GeneratedLeagueTeam[] =>
  generateLeagueTeams({
    ...recipe,
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
    idFactory: { teamId: () => generateTeamId() },
  });
