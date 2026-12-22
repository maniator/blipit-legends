import { shirtNumbers } from "@blipit/league";

import type { TeamWithRoster } from "@storage/types";

/**
 * The number each player on a team wears, by player id. It goes by the whole roster, so that
 * nobody's number depends on who plays today, and works before the numbers are saved.
 */
export const teamShirtNumbers = ({
  id,
  roster: { lineup, bench = [], pitchers },
}: Pick<TeamWithRoster, "id" | "roster">): ReadonlyMap<string, number> =>
  shirtNumbers(id, [...lineup, ...bench, ...pitchers]);

/** For a team that isn't saved, or hasn't been read yet. */
export const NO_SHIRT_NUMBERS: ReadonlyMap<string, number> = new Map();
