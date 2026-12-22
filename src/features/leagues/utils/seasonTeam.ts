import type { SeasonTeamRecord } from "@feat/league/storage/types";

import type { TeamPlayer } from "@storage/types";

/** The team's name when the season began. */
export const seasonTeamName = ({ rosterSnapshot, customTeamId }: SeasonTeamRecord): string => {
  const { city, name } = rosterSnapshot as { city?: string; name?: string };
  return [city, name ?? customTeamId].filter(Boolean).join(" ");
};

type LockedPlayers = Partial<Record<"lineup" | "bench" | "pitchers", TeamPlayer[]>>;

/**
 * The players locked in when the season began, in the order the team page lists them. They stay
 * the same when the team is edited or deleted later.
 */
export const seasonTeamPlayers = ({ rosterSnapshot }: SeasonTeamRecord): TeamPlayer[] => {
  const { lineup = [], bench = [], pitchers = [] } = rosterSnapshot as LockedPlayers;
  return [...lineup, ...bench, ...pitchers];
};
