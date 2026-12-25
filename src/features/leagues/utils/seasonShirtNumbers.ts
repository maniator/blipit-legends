import { isShirtNumber, shirtNumbers, type ShirtWearer } from "@blipit/league";
import type { SeasonTeamRecord } from "@feat/league/storage/types";

import type { TeamRoster } from "@storage/types";

/**
 * The number each player wears for a team in a season, by player id.
 *
 * A season keeps its own copy of the players. Copies from before numbers were saved have none, so
 * those come from the players themselves.
 *
 * @param saved The players of the team as they are saved now.
 */
export const seasonShirtNumbers = (
  { customTeamId, rosterSnapshot }: Pick<SeasonTeamRecord, "customTeamId" | "rosterSnapshot">,
  saved: readonly ShirtWearer[],
): ReadonlyMap<string, number> => {
  const { lineup = [], bench = [], pitchers = [] } = rosterSnapshot as Partial<TeamRoster>;
  const now = new Map(saved.map(({ id, jerseyNumber }) => [id, jerseyNumber]));
  return shirtNumbers(
    customTeamId,
    [...lineup, ...bench, ...pitchers]
      .map(({ id, jerseyNumber }) => ({
        id,
        jerseyNumber: isShirtNumber(jerseyNumber) ? jerseyNumber : now.get(id),
      }))
      // Of two with the same number, the one who keeps it when numbers are filled in.
      .sort((a, b) => (a.id < b.id ? -1 : 1)),
  );
};
