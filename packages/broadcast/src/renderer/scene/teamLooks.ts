import type { TeamLook } from "@blipit/scene3d/renderer/types";
import type { State } from "@feat/gameplay/context/index";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { autoTeamColors, matchupColors } from "@shared/utils/teamColors";

import type { PlayerLook, TeamColors } from "@storage/types";

const initials = (label: string): string => {
  const words = label
    .replace(/[^\p{L}\p{N} ]/gu, "")
    .split(/\s+/)
    .filter(Boolean);
  const text = words.length >= 3 ? words.map((w) => w[0]).join("") : (words[0] ?? "BL");
  return text.slice(0, 3).toUpperCase();
};

/** What is saved about a team that shows on the field. */
interface SavedLook {
  colors?: TeamColors;
  abbreviation?: string;
  /** Each player's shirt number, by player id. */
  numbers?: Readonly<Record<string, number>>;
  /** How each player looks, by player id. */
  players?: Readonly<Record<string, PlayerLook>>;
  /** What its logo and jersey are drawn from. */
  logo?: TeamWithLogo;
}
/** By team id. */
export type SavedLooks = Readonly<Record<string, SavedLook>>;

/**
 * [away, home]. Teams keep the colors they picked until a game starts. Home wears white. The road
 * team wears its color, unless the two sides would look the same, in which case it changes.
 */
export const teamLooks = (
  { teams, teamLabels }: Pick<State, "teams" | "teamLabels">,
  saved: SavedLooks = {},
): readonly [TeamLook, TeamLook] => {
  const [away, home] = teams.map((id) => saved[id]?.colors ?? autoTeamColors(id));
  return matchupColors(away, home).map(
    (colors, team): TeamLook => ({
      ...colors,
      ...(team === 0 && colors !== away ? { fanColors: away } : {}),
      home: team === 1,
      abbreviation: saved[teams[team]]?.abbreviation || initials(teamLabels?.[team] ?? teams[team]),
      logo: saved[teams[team]]?.logo,
    }),
  ) as [TeamLook, TeamLook];
};
