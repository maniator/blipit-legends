/**
 * Sim-to-next-user-game batch loop.
 *
 * Sequentially simulates every scheduled season game until the next game
 * involving the user's team is reached. Returns the ID of that game.
 *
 * PRNG contract: each call to runHeadlessGame internally calls reinitSeed(),
 * which mutates the global mulberry32 PRNG. Games MUST be processed sequentially
 * (one at a time) — never in parallel. Parallel execution would interleave PRNG
 * calls and break determinism.
 *
 * Sort order: games are ordered by [gameDay ASC, id ASC]. The `id` field uses
 * nanoid with an `sg_` prefix — lexicographic tie-breaking within a game day is
 * stable and consistent across runs.
 *
 * The user's own game is NOT simulated headlessly — it is returned as `nextGameId`
 * for the caller to handle (either watch mode or quick-sim).
 */
import { isPlayoffGame } from "@blipit/league";
import { isSeasonActive } from "@feat/league/utils/seasonLock";
import { appLog } from "@shared/utils/logger";
import { nanoid } from "nanoid";

import { getDb } from "@storage/db";

import { runHeadlessGame } from "./runHeadlessGame";

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export interface AdvanceToUserGameInput {
  seasonId: string;
  /** seasonTeamId of the user's enrolled team. */
  userSeasonTeamId: string;
}

export interface AdvanceToUserGameResult {
  /**
   * The seasonGameId of the next game involving the user's team,
   * or null if the user has no games left. Every other game has then been
   * simulated too, unless one is stuck in progress or belongs to a final without the user.
   */
  nextGameId: string | null;
  gamesSimulated: number;
}

/**
 * Advances the season by simulating all scheduled games that precede the
 * user's next game, then returns the user's next game ID. When the user has no
 * games left, the rest of the regular season is simulated.
 */
export async function advanceToUserGame(
  input: AdvanceToUserGameInput,
): Promise<AdvanceToUserGameResult> {
  const { seasonId, userSeasonTeamId } = input;

  // Single claim token for the entire advance pass — helps with debugging.
  const claimToken = nanoid(12);
  let gamesSimulated = 0;

  while (true) {
    const db = await getDb();

    // Re-query every iteration so currentGameDay advances are reflected.
    const allPending = await db.seasonGames
      .find({
        selector: {
          seasonId,
          status: { $in: ["scheduled", "in_progress"] },
        },
      })
      .exec();

    const isUsers = (g: { homeSeasonTeamId: string; awaySeasonTeamId: string }) =>
      g.homeSeasonTeamId === userSeasonTeamId || g.awaySeasonTeamId === userSeasonTeamId;
    // Nobody skips the final by accident: a game of other teams is simulated only when asked for.
    const pending = allPending.filter((g) => isUsers(g) || !isPlayoffGame(g));

    if (pending.length === 0) {
      // Season is complete, or only the final of other teams is left.
      return { nextGameId: null, gamesSimulated };
    }

    // Sort by [gameDay ASC, id ASC] — deterministic ordering.
    const sorted = [...pending].sort((a, b) => {
      if (a.gameDay !== b.gameDay) return a.gameDay - b.gameDay;
      return a.id.localeCompare(b.id);
    });

    // Find the next game involving the user's team.
    const nextUserGame = sorted.find(isUsers);

    // Find games that must be simulated before the user's next game. Once the user has
    // no games left that is every remaining game, so the standings are final.
    const headlessBefore = nextUserGame
      ? sorted.filter(
          (g) =>
            g.gameDay < nextUserGame.gameDay ||
            (g.gameDay === nextUserGame.gameDay && g.id < nextUserGame.id),
        )
      : sorted;

    if (nextUserGame && headlessBefore.length === 0) {
      // Nothing to sim — user's game is next.
      return { nextGameId: nextUserGame.id, gamesSimulated };
    }

    // Simulate one game at a time — must be sequential (global PRNG).
    let madeProgress = false;
    for (const game of headlessBefore) {
      // The season can be abandoned from another page while this is still running.
      if (!(await isSeasonActive(db, seasonId))) return { nextGameId: null, gamesSimulated };

      const outcome = await runHeadlessGame({
        seasonGameId: game.id,
        claimToken,
      });

      if (outcome.status === "completed") {
        gamesSimulated++;
        madeProgress = true;
      } else if (outcome.status === "already_complete") {
        madeProgress = true; // treat existing-complete as forward progress
      } else {
        appLog.warn(
          `[advanceToUserGame] Unexpected outcome for game ${game.id}: ${outcome.status}`,
        );
      }
    }

    // If no progress was made (all headless games returned already_claimed /
    // not_found), the season is stuck — break to avoid an infinite busy loop.
    // The caller should run resetStaleInProgressGames() and retry.
    if (!madeProgress) {
      appLog.error(
        `[advanceToUserGame] No progress — ${headlessBefore.length} game(s) stuck ` +
          "(in_progress or not_found). Call resetStaleInProgressGames() and retry.",
      );
      return { nextGameId: nextUserGame?.id ?? null, gamesSimulated };
    }
  }
}
