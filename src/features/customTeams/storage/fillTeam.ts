import { fillRoster, fnv1a, rosterSize } from "@blipit/league";

import { generatePlayerId } from "@storage/generateId";

import type { makeCustomTeamStore } from "./customTeamStore";

/**
 * Fills a saved team to 26 with generated players. Everybody who is there stays as they are, and
 * the team stays in its leagues' history with the rosters it had.
 *
 * @returns How many players joined.
 * @throws CustomTeamLockedError while the team plays in a league.
 */
export async function fillTeam(
  store: Pick<ReturnType<typeof makeCustomTeamStore>, "getCustomTeam" | "updateCustomTeam">,
  id: string,
): Promise<number> {
  const team = await store.getCustomTeam(id);
  if (!team) throw new Error("This team no longer exists.");
  const roster = fillRoster(team.roster, {
    seed: parseInt(fnv1a(`fill:${id}`), 16),
    newPlayerId: generatePlayerId,
  });
  const joined = rosterSize(roster) - rosterSize(team.roster);
  if (joined > 0) await store.updateCustomTeam(id, { roster });
  return joined;
}
