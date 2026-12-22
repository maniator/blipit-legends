/**
 * GameHistoryStore — persists completed-game records, batting stats, and pitcher stats.
 *
 * Critical rules:
 *   - commitCompletedGame is idempotent: calling it multiple times with the same
 *     gameInstanceId always writes exactly one CompletedGameRecord and one stat row per player/pitcher.
 *     If the CompletedGameRecord already exists (concurrent insert or prior partial write),
 *     any missing stat rows are still written so no stats are permanently lost.
 *   - Loading an already-FINAL save must NOT call this function — the caller
 *     (useGameHistorySync) is responsible for checking the save state before committing.
 *   - Export/import is idempotent: re-importing the same bundle skips existing rows.
 */
import {
  battingLeaders,
  careerBattingTotals,
  MIN_AB_FOR_AVG_LEADER,
  MIN_OUTS_FOR_ERA_LEADER,
  pitchingLeaders,
  summarizeCareer,
  totalBattingByPlayer,
  totalPitchingByPlayer,
} from "@blipit/league";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import { fnv1a } from "@storage/hash";
import { readStoredDocs } from "@storage/storedDocs";
import type {
  BatterGameStatRecord,
  BattingLeader,
  CompletedGameRecord,
  ExportedGameHistory,
  ImportGameHistoryResult,
  PitcherGameStatRecord,
  PitchingLeader,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
  TeamCareerSummary,
} from "@storage/types";

export { MIN_AB_FOR_AVG_LEADER, MIN_OUTS_FOR_ERA_LEADER };

/** Schema version written to every new CompletedGameRecord / stat row. */
const HISTORY_SCHEMA_VERSION = 1;
/** The version of games and stat rows that come from the new engine. */
export const NEW_ENGINE_HISTORY_VERSION = 2;

/** The version of a row from a file. */
const versionOf = ({ schemaVersion }: { schemaVersion?: number }): number =>
  schemaVersion === NEW_ENGINE_HISTORY_VERSION ? schemaVersion : HISTORY_SCHEMA_VERSION;

/** Signing key for game-history export bundles. */
export const GAME_HISTORY_EXPORT_KEY = "ballgame:gameHistory:v1";

/** Returns true when an RxDB error is a primary-key conflict (concurrent insert). */
function isConflictError(err: unknown): boolean {
  return Boolean(err && typeof err === "object" && (err as { code?: string }).code === "CONFLICT");
}

type GetDb = () => Promise<BallgameDb>;

type Result = Pick<
  CompletedGameRecord,
  "homeScore" | "awayScore" | "innings" | "rngState" | "committedBySaveId"
>;

/** Whether two results can be of one game that was played once. */
const isSameRun = (a: Result, b: Result): boolean =>
  a.homeScore === b.homeScore &&
  a.awayScore === b.awayScore &&
  a.innings === b.innings &&
  (a.rngState ?? null) === (b.rngState ?? null);

const isSameSave = (a: Result, b: Result): boolean =>
  !a.committedBySaveId || !b.committedBySaveId || a.committedBySaveId === b.committedBySaveId;

type NewCompletedGame = Omit<CompletedGameRecord, "id" | "schemaVersion"> &
  Partial<Pick<CompletedGameRecord, "schemaVersion">>;

function buildStore(getDbFn: GetDb) {
  /**
   * Writes one CompletedGameRecord + N BatterGameStatRecord rows + M PitcherGameStatRecord rows for a completed game.
   * Fully idempotent at the game, batting-stat, and pitcher-stat row level.
   * `gameMeta.schemaVersion` goes for the rows too.
   */
  async function commitCompletedGame(
    gameInstanceId: string,
    gameMeta: NewCompletedGame,
    statRows: Omit<BatterGameStatRecord, "id" | "schemaVersion" | "createdAt">[],
    pitcherRows: Omit<PitcherGameStatRecord, "id" | "schemaVersion" | "createdAt">[] = [],
  ): Promise<void> {
    const db = await getDbFn();
    const { schemaVersion = HISTORY_SCHEMA_VERSION } = gameMeta;

    // Of two games that go on from saves of the same one, the first to end counts.
    const isOfAnother = (counted: CompletedGameRecord | undefined): boolean => {
      if (!counted) return false;
      if (versionOf(counted) !== versionOf({ schemaVersion })) return true;
      if (schemaVersion !== NEW_ENGINE_HISTORY_VERSION) return false;
      return !isSameRun(counted, gameMeta) || !isSameSave(counted, gameMeta);
    };
    const readCounted = async () => (await readStoredDocs(db.completedGames, [gameInstanceId]))[0];

    const existing = await readCounted();
    if (isOfAnother(existing)) return;

    if (!existing) {
      const gameDoc: CompletedGameRecord = {
        id: gameInstanceId,
        ...gameMeta,
        schemaVersion,
      };

      try {
        await db.completedGames.insert(gameDoc);
      } catch (err) {
        if (!isConflictError(err)) {
          throw err;
        }
        if (isOfAnother(await readCounted())) return;
      }
    }

    const now = Date.now();

    // Write batting stat rows.
    if (statRows.length > 0) {
      const statDocs: BatterGameStatRecord[] = statRows.map((row) => ({
        ...row,
        id: `${gameInstanceId}:${row.teamId}:${row.playerId}`,
        createdAt: now,
        schemaVersion,
      }));

      const statIds = statDocs.map((s) => s.id);
      const existingStatDocs = await db.batterGameStats.findByIds(statIds).exec();
      const existingStatIds = new Set(existingStatDocs.keys());
      const missingStats = statDocs.filter((s) => !existingStatIds.has(s.id));

      if (missingStats.length > 0) {
        await db.batterGameStats.bulkInsert(missingStats);
      }
    }

    // Write pitcher stat rows.
    if (pitcherRows.length > 0) {
      const pitcherDocs: PitcherGameStatRecord[] = pitcherRows.map((row) => ({
        ...row,
        id: `${gameInstanceId}:${row.teamId}:${row.playerId}`,
        createdAt: now,
        schemaVersion,
      }));

      const pitcherIds = pitcherDocs.map((p) => p.id);
      const existingPitcherDocs = await db.pitcherGameStats.findByIds(pitcherIds).exec();
      const existingPitcherIds = new Set(existingPitcherDocs.keys());
      const missingPitchers = pitcherDocs.filter((p) => !existingPitcherIds.has(p.id));

      if (missingPitchers.length > 0) {
        await db.pitcherGameStats.bulkInsert(missingPitchers);
      }
    }
  }

  /** Removes a game and all its player stats, for a game that turns out not to count. */
  async function removeCompletedGame(gameId: string): Promise<void> {
    const db = await getDbFn();
    const query = { selector: { gameId } };
    await db.batterGameStats.find(query).remove();
    await db.pitcherGameStats.find(query).remove();
    // The game itself goes last: replacing it notices an interrupted cleanup and does it again.
    await db.completedGames.find({ selector: { id: gameId } }).remove();
  }

  /**
   * Stores a completed game in place of an earlier run of the same game, so that the stats never
   * mix two runs. Used for season games, which can be started again until one result counts.
   */
  async function replaceCompletedGame(
    ...args: Parameters<typeof commitCompletedGame>
  ): Promise<void> {
    const [gameId, gameMeta] = args;
    const db = await getDbFn();
    const earlier = await db.completedGames.findOne(gameId).exec();
    const isAnotherRun =
      earlier && (!isSameRun(earlier, gameMeta) || versionOf(earlier) !== versionOf(gameMeta));
    if (isAnotherRun) await removeCompletedGame(gameId);
    await commitCompletedGame(...args);
  }

  /**
   * Returns cumulative career batting totals for a set of player IDs.
   * Performs a single bulk query and aggregates in memory.
   */
  async function getCareerStats(
    playerIds: string[],
    options?: { excludeGameId?: string },
  ): Promise<
    Record<string, BatterGameStatRecord["batting"] & { gamesPlayed: number; teamId: string }>
  > {
    if (playerIds.length === 0) return {};
    const db = await getDbFn();

    const allRows = await db.batterGameStats
      .find({ selector: { playerId: { $in: playerIds } } })
      .exec();

    return careerBattingTotals(
      allRows
        .map((row) => row.toJSON() as BatterGameStatRecord)
        // Exclude the current (in-progress) game so that live gameStats can be
        // merged on top without double-counting after game-over commit.
        .filter((row) => !options?.excludeGameId || row.gameId !== options.excludeGameId),
    );
  }

  /**
   * Returns all batting stat rows for a single player ID, ordered by createdAt ascending.
   * Used for the player career page game-by-game log.
   */
  async function getPlayerCareerBatting(playerId: string): Promise<BatterGameStatRecord[]> {
    const db = await getDbFn();
    const rows = await db.batterGameStats
      .find({ selector: { playerId }, sort: [{ createdAt: "asc" }] })
      .exec();
    return rows.map((r) => r.toJSON() as BatterGameStatRecord);
  }

  /**
   * Returns all pitching stat rows for a single pitcher ID, ordered by createdAt ascending.
   * Used for the player career page game-by-game log.
   */
  async function getPlayerCareerPitching(playerId: string): Promise<PitcherGameStatRecord[]> {
    const db = await getDbFn();
    const rows = await db.pitcherGameStats
      .find({ selector: { playerId }, sort: [{ createdAt: "asc" }] })
      .exec();
    return rows.map((r) => r.toJSON() as PitcherGameStatRecord);
  }

  /**
   * Returns cumulative career batting stats for all players associated with a team.
   * Queries by teamId.
   */
  async function getTeamCareerBattingStats(teamId: string): Promise<TeamCareerBattingStatsRow[]> {
    const db = await getDbFn();
    const rows = await db.batterGameStats.find({ selector: { teamId } }).exec();

    return totalBattingByPlayer(rows.map((row) => row.toJSON() as BatterGameStatRecord));
  }

  /**
   * Returns cumulative career pitching stats for all pitchers associated with a team.
   * Queries by teamId.
   */
  async function getTeamCareerPitchingStats(teamId: string): Promise<TeamCareerPitchingStatsRow[]> {
    const db = await getDbFn();
    const rows = await db.pitcherGameStats.find({ selector: { teamId } }).exec();

    return totalPitchingByPlayer(rows.map((row) => row.toJSON() as PitcherGameStatRecord));
  }

  /** Exports all game history (batting + pitching) as a signed portable bundle. */
  async function exportGameHistory(): Promise<string> {
    const db = await getDbFn();
    const games = await db.completedGames.find().exec();
    const stats = await db.batterGameStats.find().exec();
    const pitcherStats = await db.pitcherGameStats.find().exec();

    const teamIds = new Set<string>();
    for (const g of games) {
      teamIds.add(g.homeTeamId);
      teamIds.add(g.awayTeamId);
    }
    for (const s of stats) {
      teamIds.add(s.teamId);
      teamIds.add(s.opponentTeamId);
    }
    for (const s of pitcherStats) {
      teamIds.add(s.teamId);
      teamIds.add(s.opponentTeamId);
    }

    const payload: ExportedGameHistory["payload"] = {
      games: games.map((g) => g.toJSON() as CompletedGameRecord),
      playerGameStats: stats.map((s) => s.toJSON() as BatterGameStatRecord),
      pitcherGameStats: pitcherStats.map((s) => s.toJSON() as PitcherGameStatRecord),
      requiredTeamIds: Array.from(teamIds),
    };

    const sig = fnv1a(GAME_HISTORY_EXPORT_KEY + JSON.stringify(payload));

    const bundle: ExportedGameHistory = {
      type: "gameHistory",
      formatVersion: 1,
      exportedAt: new Date().toISOString(),
      payload,
      sig,
    };

    return JSON.stringify(bundle, null, 2);
  }

  /**
   * Imports a signed game-history bundle.
   * - Validates signature and format version (only v1 is accepted).
   * - Validates that all required team IDs exist locally.
   * - Merges idempotently: skips any game or stat row whose ID already exists.
   */
  async function importGameHistory(
    json: string,
    existingTeamIds: Set<string>,
  ): Promise<ImportGameHistoryResult> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      throw new Error("Invalid JSON in game history bundle.");
    }

    const bundle = parsed as Partial<ExportedGameHistory>;
    if (bundle.type !== "gameHistory") {
      throw new Error(`Unexpected bundle type: ${String(bundle.type ?? "(none)")}`);
    }
    if (bundle.formatVersion !== 1) {
      throw new Error(`Unsupported game history format version: ${String(bundle.formatVersion)}`);
    }
    if (!bundle.payload || typeof bundle.payload !== "object") {
      throw new Error("Game history bundle is missing payload.");
    }

    // Verify signature.
    const expectedSig = fnv1a(GAME_HISTORY_EXPORT_KEY + JSON.stringify(bundle.payload));
    if (bundle.sig !== expectedSig) {
      throw new Error(
        "Game history bundle signature is invalid. The file may have been tampered with.",
      );
    }

    const games = bundle.payload.games ?? [];
    const stats = bundle.payload.playerGameStats ?? [];
    const pitcherStats = bundle.payload.pitcherGameStats ?? [];

    // Validates that a team-ID field is a non-empty string; throws a descriptive error
    // if the value is missing or has an unexpected type (e.g. in a hand-crafted bundle
    // that has passed signature validation but contains malformed row data).
    const requireStringTeamId = (value: unknown, field: string): string => {
      if (typeof value !== "string" || value.length === 0) {
        throw new Error(
          `Invalid game history bundle: expected non-empty string for ${field}, got ${JSON.stringify(value)}.`,
        );
      }
      return value;
    };

    // Validate custom team IDs from the actual rows, not just the advisory requiredTeamIds list.
    // Only ct_* IDs are persisted in the local custom-teams store; built-in team IDs (those
    // without the ct_ prefix) are always available and must not be checked against the store.
    // The advisory list is type-guarded (non-strings silently skipped); row-level IDs throw.
    const requiredTeamIds = new Set<string>();
    for (const id of bundle.payload.requiredTeamIds ?? []) {
      if (typeof id === "string" && id.length > 0) requiredTeamIds.add(id);
    }
    for (const game of games) {
      requiredTeamIds.add(requireStringTeamId(game.homeTeamId as unknown, "game.homeTeamId"));
      requiredTeamIds.add(requireStringTeamId(game.awayTeamId as unknown, "game.awayTeamId"));
    }
    for (const stat of stats) {
      requiredTeamIds.add(requireStringTeamId(stat.teamId as unknown, "playerGameStat.teamId"));
      requiredTeamIds.add(
        requireStringTeamId(stat.opponentTeamId as unknown, "playerGameStat.opponentTeamId"),
      );
    }
    for (const stat of pitcherStats) {
      requiredTeamIds.add(requireStringTeamId(stat.teamId as unknown, "pitcherGameStat.teamId"));
      requiredTeamIds.add(
        requireStringTeamId(stat.opponentTeamId as unknown, "pitcherGameStat.opponentTeamId"),
      );
    }
    const missingTeamIds = Array.from(requiredTeamIds)
      .filter((id) => id.startsWith("ct_"))
      .filter((id) => !existingTeamIds.has(id));
    if (missingTeamIds.length > 0) {
      throw new Error(
        `Cannot import game history: the following teams are missing from your local install. ` +
          `Please import those teams first, then re-import this history bundle.\n` +
          `Missing team IDs: ${missingTeamIds.join(", ")}`,
      );
    }

    const db = await getDbFn();

    // Games.
    const gameIds = games.map((g) => g.id);
    const existingGameRecords =
      gameIds.length > 0 ? await db.completedGames.findByIds(gameIds).exec() : new Map();
    const existingGameIds = new Set(existingGameRecords.keys());
    const gamesToInsert = games.filter((g) => !existingGameIds.has(g.id));

    let gamesCreated = 0;
    const gamesSkipped = existingGameIds.size;

    if (gamesToInsert.length > 0) {
      const result = await db.completedGames.bulkInsert(
        gamesToInsert.map((g) => ({ ...g, schemaVersion: versionOf(g) })),
      );
      gamesCreated = result.success.length;
    }

    // Batting stats.
    const statIds = stats.map((s) => s.id);
    const existingStatDocs =
      statIds.length > 0 ? await db.batterGameStats.findByIds(statIds).exec() : new Map();
    const existingStatIds = new Set(existingStatDocs.keys());
    const statsToInsert = stats.filter((s) => !existingStatIds.has(s.id));

    let statsCreated = 0;
    const statsSkipped = existingStatIds.size;

    if (statsToInsert.length > 0) {
      const result = await db.batterGameStats.bulkInsert(
        statsToInsert.map((s) => ({
          ...s,
          schemaVersion: versionOf(s),
        })),
      );
      statsCreated = result.success.length;
    }

    // Pitcher stats.
    const pitcherIds = pitcherStats.map((p) => p.id);
    const existingPitcherDocs =
      pitcherIds.length > 0 ? await db.pitcherGameStats.findByIds(pitcherIds).exec() : new Map();
    const existingPitcherIds = new Set(existingPitcherDocs.keys());
    const pitchersToInsert = pitcherStats.filter((p) => !existingPitcherIds.has(p.id));

    let pitcherStatsCreated = 0;
    const pitcherStatsSkipped = existingPitcherIds.size;

    if (pitchersToInsert.length > 0) {
      const result = await db.pitcherGameStats.bulkInsert(
        pitchersToInsert.map((p) => ({
          ...p,
          schemaVersion: versionOf(p),
        })),
      );
      pitcherStatsCreated = result.success.length;
    }

    return {
      gamesCreated,
      gamesSkipped,
      statsCreated,
      statsSkipped,
      pitcherStatsCreated,
      pitcherStatsSkipped,
    };
  }

  /**
   * Returns aggregate career team stats from completed games (W/L/T, RS/RA, streak, last10).
   * Games are computed by matching teamId against homeTeamId or awayTeamId.
   * Tied games (rs === ra) are tracked separately and excluded from win-percentage calculation.
   *
   * Uses two separate indexed queries instead of $or to ensure reliable index hits on
   * RxDB v17 beta.7 / Dexie (IndexedDB) — $or is not guaranteed to use indexes in this version.
   */
  async function getTeamCareerSummary(teamId: string): Promise<TeamCareerSummary> {
    const db = await getDbFn();
    const [homeRows, awayRows] = await Promise.all([
      db.completedGames.find({ selector: { homeTeamId: teamId } }).exec(),
      db.completedGames.find({ selector: { awayTeamId: teamId } }).exec(),
    ]);

    return summarizeCareer(teamId, [
      ...homeRows.map((r) => r.toJSON() as CompletedGameRecord),
      ...awayRows.map((r) => r.toJSON() as CompletedGameRecord),
    ]);
  }

  /**
   * Returns batting leaders (HR, AVG, RBI) for a team.
   * Players below the AB threshold are excluded from the AVG leader calculation.
   * Tie-breaking: value desc, then gamesPlayed desc, then name asc.
   *
   * Pass `options.rows` (pre-fetched from `getTeamCareerBattingStats`) to skip
   * a redundant DB query when the caller already has the rows.
   */
  async function getTeamBattingLeaders(
    teamId: string,
    options: {
      minAbForAvg?: number;
      rows?: TeamCareerBattingStatsRow[];
    } = {},
  ): Promise<{
    hrLeader: BattingLeader | null;
    avgLeader: BattingLeader | null;
    rbiLeader: BattingLeader | null;
  }> {
    const minAb = options.minAbForAvg ?? MIN_AB_FOR_AVG_LEADER;
    const rows = options.rows ?? (await getTeamCareerBattingStats(teamId));

    return battingLeaders(rows, minAb);
  }

  /**
   * Returns pitching leaders (ERA, SV, K) for a team.
   * Players below the outs threshold are excluded from the ERA leader calculation.
   * Tie-breaking: value desc (ERA: asc), then gamesPlayed desc, then name asc.
   *
   * Pass `options.rows` (pre-fetched from `getTeamCareerPitchingStats`) to skip
   * a redundant DB query when the caller already has the rows.
   */
  async function getTeamPitchingLeaders(
    teamId: string,
    options: {
      minOutsForEra?: number;
      rows?: TeamCareerPitchingStatsRow[];
    } = {},
  ): Promise<{
    eraLeader: PitchingLeader | null;
    savesLeader: PitchingLeader | null;
    strikeoutsLeader: PitchingLeader | null;
  }> {
    const minOuts = options.minOutsForEra ?? MIN_OUTS_FOR_ERA_LEADER;
    const rows = options.rows ?? (await getTeamCareerPitchingStats(teamId));

    return pitchingLeaders(rows, minOuts);
  }

  return {
    commitCompletedGame,
    replaceCompletedGame,
    removeCompletedGame,
    getCareerStats,
    getPlayerCareerBatting,
    getPlayerCareerPitching,
    getTeamCareerBattingStats,
    getTeamCareerPitchingStats,
    getTeamCareerSummary,
    getTeamBattingLeaders,
    getTeamPitchingLeaders,
    exportGameHistory,
    importGameHistory,
  };
}

/** Default GameHistoryStore backed by the IndexedDB singleton. */
export const GameHistoryStore = buildStore(getDb);

/**
 * Factory for creating a GameHistoryStore with a custom db getter — useful for tests.
 */
export const makeGameHistoryStore = (getDbFn: GetDb) => buildStore(getDbFn);
