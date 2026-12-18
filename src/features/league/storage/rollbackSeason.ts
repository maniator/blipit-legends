import { makeCustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { appLog } from "@shared/utils/logger";

import type { BallgameDb } from "@storage/db";

/**
 * Retry a transient cleanup failure once. Persistent storage errors must not
 * interrupt the remaining compensating writes or mask the original failure.
 */
export async function rollbackSeasonWrite(label: string, run: () => Promise<void>) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await run();
      return;
    } catch (cleanupError) {
      appLog.error(`[leagueStore] Failed to roll back ${label}:`, cleanupError);
    }
  }
}

/** Only pass IDs returned by successful insert-only writes in this attempt. */
export async function rollbackGeneratedLeagueTeams(db: BallgameDb, teamIds: readonly string[]) {
  const ctStore = makeCustomTeamStore(() => Promise.resolve(db));
  for (const id of teamIds) {
    await rollbackSeasonWrite(`generated team ${id}`, async () => {
      // The failed season's membership has already been removed. Preserve a
      // roster if another setup has since enrolled the same team.
      const team = await db.teams.findOne(id).exec();
      if (team && !team.activeLeagueIds?.length) await ctStore.deleteCustomTeam(id);
    });
  }
}
