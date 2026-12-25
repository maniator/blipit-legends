import { fillRoster, fnv1a, missingPlayers, rosterSize } from "@blipit/league";

import { generatePlayerId } from "@storage/generateId";
import type { TeamPlayer, TeamRoster } from "@storage/types";

import { demoRoster } from "../generation/demoRoster";
import { DEMO_TEAMS } from "../generation/demoTeams";
import type { makeCustomTeamStore } from "./customTeamStore";
import { updateDemoTeam } from "./updateDemoTeams";

type Store = Pick<
  ReturnType<typeof makeCustomTeamStore>,
  "getCustomTeam" | "updateCustomTeam" | "listPlayerLooks"
>;

/** A demo team that was changed gets the pitchers that everybody's demo team has, first of all. */
async function withDemoPitchers(store: Store, id: string, roster: TeamRoster): Promise<TeamRoster> {
  const def = DEMO_TEAMS.find(({ demoId }) => demoId === id);
  if (!def) return roster;
  const everyone = [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers];
  const names = new Set(everyone.map(({ name }) => name.toLowerCase()));
  const free = demoRoster(def).pitchers.filter(({ name }) => !names.has(name.toLowerCase()));
  // One of them may have gone to another team, and stays there.
  const taken = await store.listPlayerLooks(free.map((player) => player.id));
  const joining = missingPlayers(roster).pitchers.flatMap((role): TeamPlayer[] => {
    const at = free.findIndex(({ pitchingRole }) => pitchingRole === role);
    return at < 0 ? [] : free.splice(at, 1);
  });
  return {
    ...roster,
    pitchers: [
      ...roster.pitchers,
      ...joining.map((player) =>
        taken[player.id] ? { ...player, id: generatePlayerId() } : player,
      ),
    ],
  };
}

/**
 * Fills a saved team to 26. Everybody who is there stays as they are, and the team stays in its
 * leagues' history with the rosters it had. A demo team gets its own players, and one that nobody
 * changed becomes the demo team of today.
 *
 * @returns How many players joined.
 * @throws CustomTeamLockedError while the team plays in a league.
 */
export async function fillTeam(store: Store, id: string): Promise<number> {
  const team = await store.getCustomTeam(id);
  if (!team) throw new Error("This team no longer exists.");
  const before = rosterSize(team.roster);
  if (await updateDemoTeam(store, id)) {
    return rosterSize((await store.getCustomTeam(id))!.roster) - before;
  }
  const roster = fillRoster(await withDemoPitchers(store, id, team.roster), {
    seed: parseInt(fnv1a(`fill:${id}`), 16),
    newPlayerId: generatePlayerId,
  });
  const joined = rosterSize(roster) - before;
  if (joined > 0) await store.updateCustomTeam(id, { roster });
  return joined;
}
