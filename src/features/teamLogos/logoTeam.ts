import { teamColorsOf } from "@shared/utils/teamColors";

import type { TeamRecord } from "@storage/types";

import type { LogoTeam } from "./art/types";

/** The parts of a saved team that its logo and jersey are drawn from. */
export type TeamWithLogo = Pick<TeamRecord, "id" | "name" | "city" | "colors" | "logo" | "jersey">;

/** Imported files can hold anything, and a picture is no reason for a page to fail. */
const textOf = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * What to draw for a team. The name is the one the app shows: a team's saved nickname can be left
 * over from a random name that the player typed over.
 */
export const logoTeamOf = (team: TeamWithLogo): LogoTeam => ({
  id: team.id,
  city: textOf(team.city),
  nickname: textOf(team.name),
  colors: teamColorsOf(team),
  mascot: team.logo?.mascot,
});
