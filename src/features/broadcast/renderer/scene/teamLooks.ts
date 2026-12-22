import type { TeamLook } from "@feat/broadcast/renderer/types";
import type { State } from "@feat/gameplay/context/index";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { autoTeamColors, matchupColors } from "@shared/utils/teamColors";

import type { TeamColors } from "@storage/types";

const initials = (label: string): string => {
  const words = label
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  const text = words.length >= 3 ? words.map((w) => w[0]).join("") : (words[0] ?? "BL");
  return text.slice(0, 3).toUpperCase();
};

/** What users chose in the team editor, by team id. */
export type SavedLooks = Readonly<
  Record<string, { colors?: TeamColors; abbreviation?: string; logo?: TeamWithLogo }>
>;

/**
 * [away, home] colors and lettering. Teams wear their automatic colors unless others were picked.
 * Two teams in one game never look alike.
 */
export const teamLooks = (
  { teams, teamLabels }: Pick<State, "teams" | "teamLabels">,
  saved: SavedLooks = {},
): readonly [TeamLook, TeamLook] => {
  const [away, home] = teams.map((id) => saved[id]?.colors ?? autoTeamColors(id));
  return matchupColors(away, home).map(
    (colors, team): TeamLook => ({
      ...colors,
      home: team === 1,
      abbreviation: saved[teams[team]]?.abbreviation || initials(teamLabels?.[team] ?? teams[team]),
      logo: saved[teams[team]]?.logo,
    }),
  ) as [TeamLook, TeamLook];
};
