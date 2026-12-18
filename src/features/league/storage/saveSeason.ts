import type { RxCollection } from "rxdb";

import type { BallgameDb } from "@storage/db";
import { SANCTIONED_WRITE_CTX, withSanctionedCustomTeamWrite } from "@storage/sanctionedWrite";

import { buildSeason, type CreateSeasonInput } from "./buildSeason";
import { createGeneratedLeagueTeams } from "./createGeneratedLeagueTeams";
import { rollbackGeneratedLeagueTeams, rollbackSeasonWrite } from "./rollbackSeason";
import type { SeasonRecord } from "./types";

/**
 * RxDB has no transaction across collections. Record compensating writes for
 * this attempt only, and publish the active header after every row succeeds.
 */
export async function saveSeason(db: BallgameDb, input: CreateSeasonInput): Promise<SeasonRecord> {
  const teamIds = new Set(input.leagues.flatMap((league) => league.teamIds));
  const { generatedTeams = [] } = input;
  if (generatedTeams.some(({ id }) => !teamIds.has(id))) {
    throw new Error("Generated teams must be enrolled in the new season.");
  }
  const undo: Array<{ label: string; run: () => Promise<void> }> = [];

  async function insertBatch<T>(collection: RxCollection<T>, rows: T[]) {
    if (!rows.length) return;
    const result = await collection.bulkInsert(rows);
    // A single RxDB write can resolve with both successes and conflicts.
    // Keep the successful document revisions, never delete by attempted IDs.
    undo.push({
      label: collection.name,
      async run() {
        const removed = await collection.bulkRemove(result.success);
        if (removed.error.length) throw removed.error[0];
      },
    });
    if (result.error.length) {
      throw new Error(`Could not insert all ${collection.name} records. Please try again.`, {
        cause: result.error[0],
      });
    }
  }

  try {
    if (generatedTeams.length) {
      const created = await createGeneratedLeagueTeams(db, generatedTeams);
      undo.push({ label: "generated teams", run: () => rollbackGeneratedLeagueTeams(db, created) });
    }

    const { season, teams, games, playerStates } = await buildSeason(db, input);
    await withSanctionedCustomTeamWrite(SANCTIONED_WRITE_CTX, async () => {
      for (const id of teamIds) {
        const doc = await db.teams.findOne(id).exec();
        if (!doc) throw new Error(`Team ${id} is no longer available.`);
        const prior = doc.activeLeagueIds;
        if (prior?.includes(season.id)) continue;
        const enrolled = await doc.patch({ activeLeagueIds: [...(prior ?? []), season.id] });
        undo.push({
          label: `membership for ${id}`,
          run: () =>
            withSanctionedCustomTeamWrite(SANCTIONED_WRITE_CTX, async () => {
              // Filter the latest membership list so concurrent additions survive.
              await enrolled.incrementalModify((team) => {
                const remaining = team.activeLeagueIds?.filter((other) => other !== season.id);
                if (remaining?.length || prior) team.activeLeagueIds = remaining;
                else delete team.activeLeagueIds;
                return team;
              });
            }),
        });
      }
    });

    await insertBatch(db.seasonTeams, teams);
    await insertBatch(db.seasonGames, games);
    await insertBatch(db.seasonPlayerState, playerStates);
    await db.seasons.insert(season);
    return season;
  } catch (error) {
    for (const { label, run } of undo.reverse()) {
      await rollbackSeasonWrite(label, run);
    }
    throw error;
  }
}
