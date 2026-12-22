/**
 * Plays one scheduled season game without a screen, for the games a player skips:
 *   1. Claim it: scheduled → in_progress with a claimedBy token.
 *   2. Build the same setup a watched game gets: locked rosters and rotation starters.
 *   3. Play it from its derivedSeed with the real engine (synchronous, restores the PRNG).
 *   4. Store the players' career stats.
 *   5. Record the result; standings, pitcher rest and the current day follow from it.
 *
 * If the app closes before step 5 the game stays 'in_progress'. The next visit to the league
 * pages resets it to 'scheduled', and playing it again gives the same game and the same stat
 * rows, which are written only once. That is why stats go first: once a game is 'completed'
 * nobody comes back for them.
 */
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import { runHeadlessGameSim, summarizeGame } from "@feat/gameplay/sim/headless";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { buildSeasonGameSetup } from "@feat/leagues/utils/buildSeasonGameSetup";
import { loadSeasonTeamRoster } from "@feat/leagues/utils/loadSeasonTeamRoster";
import { appLog } from "@shared/utils/logger";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import type { TeamWithRoster } from "@storage/types";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type HeadlessGameOutcome =
  | { status: "completed"; homeScore: number; awayScore: number }
  | { status: "already_claimed" }
  | { status: "already_complete" }
  | { status: "not_found" };

export interface RunHeadlessGameInput {
  seasonGameId: string;
  /**
   * Per-session claim token — caller generates once per batch with nanoid(12).
   * Written to seasonGames.claimedBy while the game is in_progress.
   * Must be cleared (set to null) on completion.
   */
  claimToken: string;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

const pitcherRolesOf = (team: TeamWithRoster | null) =>
  Object.fromEntries(
    (team?.roster.pitchers ?? []).flatMap(({ id, pitchingRole }) =>
      pitchingRole ? [[id, pitchingRole]] : [],
    ),
  );

/** Plays the game and stores everything that comes out of it. */
async function playAndRecord(
  db: BallgameDb,
  game: SeasonGameRecord,
  homeTeam: SeasonTeamRecord,
  awayTeam: SeasonTeamRecord,
): Promise<{ homeScore: number; awayScore: number }> {
  const setup = await buildSeasonGameSetup(db, game, homeTeam, awayTeam, null);
  const rosters = await Promise.all([
    loadSeasonTeamRoster(db, awayTeam),
    loadSeasonTeamRoster(db, homeTeam),
  ]);

  const { finalState, rngState } = runHeadlessGameSim({
    setup: { ...setup, seed: game.derivedSeed },
    pitcherRoles: [pitcherRolesOf(rosters[0]), pitcherRolesOf(rosters[1])],
  });
  const summary = summarizeGame(finalState);
  const { homeScore, awayScore, innings } = summary;

  try {
    const { statRows, pitcherRows } = buildGameStatRows(finalState, game.id);
    await GameHistoryStore.commitCompletedGame(
      game.id,
      {
        playedAt: Date.now(),
        seed: game.derivedSeed,
        rngState,
        homeTeamId: homeTeam.customTeamId,
        awayTeamId: awayTeam.customTeamId,
        homeScore,
        awayScore,
        innings,
      },
      statRows,
      pitcherRows,
    );
  } catch (err) {
    // The season must not stop because stats could not be written.
    appLog.warn("[runHeadlessGame] could not store the player stats:", err);
  }

  await applySeasonGameResult(db, game.id, summary);
  return { homeScore, awayScore };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Runs a single scheduled season game headlessly.
 * Returns the outcome — callers should handle all variants.
 */
export async function runHeadlessGame(input: RunHeadlessGameInput): Promise<HeadlessGameOutcome> {
  const { seasonGameId, claimToken } = input;
  const db = await getDb();
  const gameDoc = await db.seasonGames.findOne({ selector: { id: seasonGameId } }).exec();

  if (!gameDoc) return { status: "not_found" };
  if (gameDoc.status === "completed") return { status: "already_complete" };
  if (gameDoc.status === "in_progress") return { status: "already_claimed" };

  // Not an atomic compare-and-set, but multiInstance:false means a single session writes.
  await gameDoc.incrementalPatch({ status: "in_progress", claimedBy: claimToken });
  const release = () => gameDoc.incrementalPatch({ status: "scheduled", claimedBy: null });

  const [homeTeamDoc, awayTeamDoc] = await Promise.all([
    db.seasonTeams.findOne({ selector: { id: gameDoc.homeSeasonTeamId } }).exec(),
    db.seasonTeams.findOne({ selector: { id: gameDoc.awaySeasonTeamId } }).exec(),
  ]);
  if (!homeTeamDoc || !awayTeamDoc) {
    appLog.warn(`[runHeadlessGame] Missing seasonTeam doc for game ${seasonGameId}`);
    await release();
    return { status: "not_found" };
  }

  try {
    const score = await playAndRecord(
      db,
      gameDoc.toJSON() as unknown as SeasonGameRecord,
      homeTeamDoc.toJSON() as unknown as SeasonTeamRecord,
      awayTeamDoc.toJSON() as unknown as SeasonTeamRecord,
    );
    return { status: "completed", ...score };
  } catch (err) {
    // Leave the game to be tried again, unless its result was already stored.
    const now = await db.seasonGames.findOne(seasonGameId).exec();
    if (now?.status === "in_progress") await release();
    throw err;
  }
}
