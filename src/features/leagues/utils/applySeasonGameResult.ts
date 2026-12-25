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
 * Once the season was abandoned the game no longer counts: its result isn't stored, and career
 * stats that were stored just before are removed.
 * Call it inside `withSeasonLock`.
 */
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import type { GameSummary } from "@feat/gameplay/sim/headless";
import { computePitcherFatigueUpdates } from "@feat/league/sim/updatePitcherFatigue";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
} from "@feat/league/storage/types";
import { patchStored, readStored } from "@feat/league/utils/seasonLock";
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

interface ApplyOptions {
  /** For a caller that settles the season itself, after several games. */
  settleLater?: boolean;
}

/** @returns Whether the game counts, which is false when its season is over. */
export async function applySeasonGameResult(
  db: BallgameDb,
  seasonGameId: string,
  result: GameSummary,
  { settleLater = false }: ApplyOptions = {},
): Promise<boolean> {
  const gameDoc = await db.seasonGames.findOne({ selector: { id: seasonGameId } }).exec();
  if (!gameDoc) {
    appLog.warn(`[applySeasonGameResult] seasonGame not found: ${seasonGameId}`);
    return false;
  }
  const isFinal = (await readStored<SeasonGameRecord>(db.seasonGames, { id: seasonGameId })).some(
    ({ status }) => status === "completed",
  );
  if (isFinal) return true;
  const [season] = await readStored<SeasonRecord>(db.seasons, { id: gameDoc.seasonId });
  if (season?.status !== "active") {
    // It was abandoned while this game was on, here or in another tab. Stats stay in a season
    // that is complete: older versions ended seasons before every game was played.
    if (season?.status === "abandoned") await GameHistoryStore.removeCompletedGame(seasonGameId);
    return false;
  }

  const pitcherRest = await computePitcherRest(db, gameDoc, result.pitchers);
  const completed = {
    status: "completed" as const,
    boxscore: { ...result, pitcherRest },
    completedAt: Date.now(),
    claimedBy: null,
  };
  await patchStored(gameDoc, completed, ({ status }) => status !== "completed");

  if (settleLater) return true;
  try {
    await settleSeason(db, gameDoc.seasonId);
  } catch (err) {
    // The result is stored, so the game must not fail. Opening the season settles it again.
    appLog.warn("[applySeasonGameResult] could not settle the season:", err);
  }
  return true;
}
