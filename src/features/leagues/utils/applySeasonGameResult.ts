/**
 * Records the result of a finished season game, whether it was skipped (runHeadlessGame),
 * watched or managed (useSeasonGameSync).
 *
 * There are no transactions across RxDB collections, so one write decides everything: the
 * game's own record becomes 'completed' and holds the result, including how rested it leaves
 * each pitcher. `settleSeason` then updates the rest of the season from it, and does so
 * again when a season is opened, in case the app was closed in between.
 *
 * Idempotent: does nothing if the game is already 'completed', also when another tab did it.
 * It also does nothing once the season was abandoned.
 * Call it inside `withSeasonLock`.
 */
import type { GameSummary } from "@feat/gameplay/sim/headless";
import { computePitcherFatigueUpdates } from "@feat/league/sim/updatePitcherFatigue";
import type { SeasonGameRecord, SeasonPlayerStateRecord } from "@feat/league/storage/types";
import { isSeasonActive, patchLatest, readStored } from "@feat/league/utils/seasonLock";
import type { PitcherRest } from "@feat/league/utils/settleSeason";
import { settleSeason } from "@feat/league/utils/settleSeason";
import { appLog } from "@shared/utils/logger";

import type { BallgameDb } from "@storage/db";

interface PlayedGame {
  seasonId: string;
  homeSeasonTeamId: string;
  awaySeasonTeamId: string;
}

/** Works out how rested the game leaves every pitcher of both teams, by seasonTeamId. */
async function computePitcherRest(
  db: BallgameDb,
  { seasonId, homeSeasonTeamId, awaySeasonTeamId }: PlayedGame,
  pitchers: GameSummary["pitchers"],
): Promise<Record<string, PitcherRest[]>> {
  const teamIds = [awaySeasonTeamId, homeSeasonTeamId];
  const [seasonDoc, teamDocs, states] = await Promise.all([
    db.seasons.findOne(seasonId).exec(),
    db.seasonTeams.findByIds(teamIds).exec(),
    readStored<SeasonPlayerStateRecord>(db.seasonPlayerState, { seasonTeamId: { $in: teamIds } }),
  ]);
  const updates = computePitcherFatigueUpdates({
    seasonId,
    rulesetVersion: seasonDoc?.rulesetVersion ?? 1,
    startingPitcherIds: pitchers.flatMap((ids) => ids.slice(0, 1)),
    reliefPitcherIds: pitchers.flatMap((ids) => ids.slice(1)),
    allPlayerStates: states,
    rosterSnapshotBySeasonTeamId: Object.fromEntries(
      [...teamDocs].map(([id, doc]) => [id, doc.rosterSnapshot]),
    ),
  });
  const teamOf = new Map(states.map((state) => [state.id, state.seasonTeamId]));
  return Object.fromEntries(
    teamIds.map((teamId) => [teamId, updates.filter(({ id }) => teamOf.get(id) === teamId)]),
  );
}

export async function applySeasonGameResult(
  db: BallgameDb,
  seasonGameId: string,
  result: GameSummary,
): Promise<void> {
  const gameDoc = await db.seasonGames.findOne({ selector: { id: seasonGameId } }).exec();
  if (!gameDoc) {
    appLog.warn(`[applySeasonGameResult] seasonGame not found: ${seasonGameId}`);
    return;
  }
  const isFinal = (await readStored<SeasonGameRecord>(db.seasonGames, { id: seasonGameId })).some(
    ({ status }) => status === "completed",
  );
  if (isFinal) return;
  // It was abandoned while this game was on, here or in another tab.
  if (!(await isSeasonActive(db, gameDoc.seasonId))) return;

  const pitcherRest = await computePitcherRest(db, gameDoc, result.pitchers);
  await patchLatest(gameDoc, {
    status: "completed",
    boxscore: { ...result, pitcherRest },
    completedAt: Date.now(),
    claimedBy: null,
  });

  try {
    await settleSeason(db, gameDoc.seasonId);
  } catch (err) {
    // The result is stored, so the game must not fail. Opening the season settles it again.
    appLog.warn("[applySeasonGameResult] could not settle the season:", err);
  }
}
