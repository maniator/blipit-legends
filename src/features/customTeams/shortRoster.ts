import {
  FULL_ROSTER,
  FULL_ROSTER_SIZE,
  hasBackupCatcher,
  missingPlayers,
  rosterSize,
} from "@blipit/league";

import type { TeamRoster } from "@storage/types";

type Roster = Pick<TeamRoster, "lineup" | "bench" | "pitchers">;

/** How many players a team is short of 26. */
export const playersShort = (roster: Roster): number =>
  Math.max(0, FULL_ROSTER_SIZE - rosterSize(roster));

/** True when filling the team would bring in pitchers, so the ones it has tire quickly. */
export const isShortOfPitchers = (roster: Roster): boolean =>
  playersShort(roster) > 0 && missingPlayers(roster).pitchers.length > 0;

/** The game needs nine hitters, wherever they are listed, and a pitcher. */
export const canPlay = ({ lineup, bench = [], pitchers }: Roster): boolean =>
  lineup.length + bench.length >= FULL_ROSTER.lineup && pitchers.length > 0;

/** Such as "9 players short, no backup catcher". Null for a team with 26 or more. */
export function shortRosterText(roster: Roster): string | null {
  const short = playersShort(roster);
  if (short === 0) return null;
  const count = `${short} ${short === 1 ? "player" : "players"} short`;
  return hasBackupCatcher(roster) ? count : `${count}, no backup catcher`;
}
