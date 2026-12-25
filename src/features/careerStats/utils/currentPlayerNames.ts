import type { TeamWithRoster } from "@storage/types";

/** What everybody on a team is called now, by player id. Past games keep the names of their day. */
export const currentPlayerNames = (
  team: Pick<TeamWithRoster, "roster"> | null | undefined,
): ReadonlyMap<string, string> => {
  const { lineup = [], bench = [], pitchers = [] } = team?.roster ?? {};
  return new Map([...lineup, ...bench, ...pitchers].map(({ id, name }) => [id, name]));
};
