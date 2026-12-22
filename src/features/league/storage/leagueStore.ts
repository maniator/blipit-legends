/**
 * Public store API for League Mode v1.
 *
 * Provides `createSeason`, `quickStart`, `advanceSeason`, `recordResult`, and
 * read helpers. All writes go through RxDB collections; `customTeams.activeLeagueIds`
 * mutations are always wrapped in `withSanctionedCustomTeamWrite`.
 *
 * Follow the `buildStore(getDbFn)` / singleton pattern from saveStore and
 * customTeamStore so tests can inject an in-memory DB via `makeLeagueStore`.
 */
import { CURRENT_RULESET_VERSION, SPRINT_SCHEDULE } from "@blipit/league";
import { populateRoster } from "@feat/customTeams/storage/customTeamRosterPersistence";
import { saveGeneratedTeams } from "@feat/customTeams/storage/generatedTeams";
import type { AutogenParity, AutogenTheme } from "@feat/league/autogen/generateLeagueTeams";
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { generateSchedule } from "@feat/league/schedule/generateSchedule";
import { advanceToUserGame } from "@feat/league/sim/advanceToUserGame";
import { playDay } from "@feat/league/sim/playDay";
import { resetStaleInProgressGames } from "@feat/league/sim/resetStaleGames";
import type { HeadlessGameOutcome } from "@feat/league/sim/runHeadlessGame";
import { runHeadlessGame } from "@feat/league/sim/runHeadlessGame";
import { computePitcherFatigueUpdates } from "@feat/league/sim/updatePitcherFatigue";
import { storedTeamIds } from "@feat/league/storage/storedTeams";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { missingTeamsReason } from "@feat/league/utils/missingTeams";
import {
  assertSeasonUpToDate,
  isSeasonActive,
  patchStored,
  readStored,
  withSeasonLock,
} from "@feat/league/utils/seasonLock";
import { QUICK_START_SEASON_NAME, seasonNameOr } from "@feat/league/utils/seasonName";
import { settleSeason } from "@feat/league/utils/settleSeason";
import { nanoid } from "nanoid";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import { generateSeasonId, generateSeasonTeamId, generateTeamId } from "@storage/generateId";
import { fnv1a } from "@storage/hash";
import { SANCTIONED_WRITE_CTX, withSanctionedCustomTeamWrite } from "@storage/sanctionedWrite";
import type { TeamRecord } from "@storage/types";

// ---------------------------------------------------------------------------
// Input / Output types
// ---------------------------------------------------------------------------

export interface CreateSeasonInput {
  name: string;
  masterSeed: string;
  preset: "mini";
  seasonLength: "sprint";
  leagues: Array<{
    id: string;
    name: string;
    teamIds: string[];
    dhEnabled: boolean;
  }>;
  /** The custom team ID the user will manage. Null means observer mode. */
  userCustomTeamId?: string | null;
}

export interface QuickStartInput {
  masterSeed: string;
  dhEnabled: boolean;
  /** What the player called the season. Left out or empty, it gets a standard name. */
  seasonName?: string;
  /** Optional explicit seed for autogen team generation. Defaults to fnv1a(masterSeed+":autogen:qs"). */
  autogenSeed?: string;
  autogenOptions: {
    count: number;
    theme: AutogenTheme;
    parity: AutogenParity;
  };
}

export interface AdvanceSeasonInput {
  seasonId: string;
  userSeasonTeamId: string;
}

export interface AdvanceSeasonResult {
  nextGameId: string | null;
  gamesSimulated: number;
  seasonComplete: boolean;
}

export interface RecordResultInput {
  seasonGameId: string;
  boxscore: { homeScore: number; awayScore: number };
}

export interface SimulateNextDayResult {
  /** Number of games that completed during this call. */
  gamesSimulated: number;
  /** True when no scheduled or in-progress games remain. */
  seasonComplete: boolean;
}

export interface PlayAheadProgress {
  played: number;
  /** How many games there are to play in all, with the ones already played. */
  total: number;
}

export interface PlayAheadInput {
  seasonId: string;
  /** How many game days to play. Left out, the season is played to the end. */
  days?: number;
  /** Aborting it stops after the game that is being played. */
  signal?: AbortSignal;
  onProgress?: (progress: PlayAheadProgress) => void;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

type GetDb = () => Promise<BallgameDb>;

/**
 * Resolves schedule parameters from a preset + seasonLength combination.
 * Throws for unknown combinations so any new preset/length forces an explicit
 * decision here rather than silently generating a bad schedule.
 */
function resolveScheduleParams(
  preset: CreateSeasonInput["preset"],
  seasonLength: CreateSeasonInput["seasonLength"],
): { gamesPerTeam: number; seriesLength: number } {
  if (preset === "mini" && seasonLength === "sprint") {
    return SPRINT_SCHEDULE;
  }
  throw new Error(
    `[leagueStore] Unsupported preset/seasonLength combination: ${preset}/${seasonLength}`,
  );
}

// ---------------------------------------------------------------------------
// Store factory
// ---------------------------------------------------------------------------

function buildStore(getDbFn: GetDb) {
  /**
   * Plays games of a season while nobody else does, starting from up-to-date data.
   *
   * @param alreadySettled For a caller that has settled the season itself on its last turn, which
   *   saves reading a long season again.
   */
  const playInTurn = <T>(
    seasonId: string,
    play: (db: BallgameDb) => Promise<T>,
    { alreadySettled = false } = {},
  ): Promise<T> =>
    withSeasonLock(async () => {
      const db = await getDbFn();
      await assertSeasonUpToDate(db, seasonId);
      await resetStaleInProgressGames(db);
      // An earlier try may have stored games and then failed to settle them. The next ones would
      // be played with the pitcher rest of the day before.
      if (!alreadySettled && (await isSeasonActive(db, seasonId))) await settleSeason(db, seasonId);
      return play(db);
    });

  /**
   * Updates a custom team's `activeLeagueIds` array by appending a season ID.
   * Must be wrapped in a sanctioned write context because these teams may
   * already be locked (enrolled in the season we are about to create).
   */
  async function appendActiveLeagueId(
    db: BallgameDb,
    customTeamId: string,
    seasonId: string,
  ): Promise<void> {
    await withSanctionedCustomTeamWrite(SANCTIONED_WRITE_CTX, async () => {
      const doc = await db.teams.findOne(customTeamId).exec();
      if (!doc) return;
      const current =
        (doc.toJSON() as unknown as { activeLeagueIds?: string[] }).activeLeagueIds ?? [];
      if (!current.includes(seasonId)) {
        await doc.patch({ activeLeagueIds: [...current, seasonId] });
      }
    });
  }

  const store = {
    /**
     * Creates a full season with schedule + team enrollments in one batch.
     *
     * Write order (minimises partial-write window):
     *   1. customTeams.activeLeagueIds (sanctioned patch per team)
     *   2. seasonTeams bulkInsert
     *   3. seasonGames bulkInsert
     *   4. seasons upsert — last, so status="active" is a reliable init signal
     */
    async createSeason(input: CreateSeasonInput): Promise<SeasonRecord> {
      const db = await getDbFn();
      const { name, masterSeed, preset, seasonLength, leagues, userCustomTeamId } = input;
      const { gamesPerTeam, seriesLength } = resolveScheduleParams(preset, seasonLength);

      const allCustomTeamIds = leagues.flatMap((l) => l.teamIds);
      const storedIds = await storedTeamIds(db, allCustomTeamIds);
      const problem = missingTeamsReason(
        allCustomTeamIds.map((id) => ({ exists: storedIds.has(id) })),
      );
      if (problem) throw new Error(problem);
      const storedTeams = await db.teams.findByIds([...storedIds]).exec();

      const seasonId = generateSeasonId();
      const now = Date.now();

      // ── 1. Build season team records and ID map ──────────────────────────
      const seasonTeamDocs: SeasonTeamRecord[] = [];

      // seasonTeamIdByCustomTeamId for schedule generation
      const seasonTeamIdByCustomTeamId: Record<string, string> = {};

      // Collect all custom team IDs across all leagues for the schedule call.
      // For multi-league seasons each league gets its own schedule; for now
      // the mini preset has a single league, so we iterate regardless.
      const leagueRecords: Array<{
        id: string;
        name: string;
        teamIds: string[];
        dhEnabled: boolean;
      }> = [];

      for (const league of leagues) {
        const leagueSeasonTeamIds: string[] = [];

        for (const customTeamId of league.teamIds) {
          // Build a roster snapshot from the stored team doc.
          const teamDoc = storedTeams.get(customTeamId);
          const rosterSnapshot: Record<string, unknown> = {};
          if (teamDoc) {
            const hydratedTeam = await populateRoster(
              db,
              teamDoc.toJSON() as unknown as TeamRecord,
            );
            rosterSnapshot["id"] = hydratedTeam.id;
            rosterSnapshot["name"] = hydratedTeam.name;
            rosterSnapshot["abbreviation"] = hydratedTeam.abbreviation;
            rosterSnapshot["city"] = hydratedTeam.city;
            rosterSnapshot["nickname"] = hydratedTeam.nickname;
            rosterSnapshot["slug"] = hydratedTeam.slug;
            rosterSnapshot["lineup"] = hydratedTeam.roster.lineup;
            rosterSnapshot["bench"] = hydratedTeam.roster.bench ?? [];
            rosterSnapshot["pitchers"] = hydratedTeam.roster.pitchers;
          }

          const seasonTeamId = generateSeasonTeamId();
          seasonTeamIdByCustomTeamId[customTeamId] = seasonTeamId;
          leagueSeasonTeamIds.push(seasonTeamId);

          seasonTeamDocs.push({
            id: seasonTeamId,
            seasonId,
            leagueId: league.id,
            customTeamId,
            rosterSnapshot,
            wins: 0,
            losses: 0,
            ties: 0,
            runDifferential: 0,
          });
        }

        leagueRecords.push({
          id: league.id,
          name: league.name,
          teamIds: league.teamIds,
          dhEnabled: league.dhEnabled,
        });
      }

      // ── 2. Generate schedule (per league) ────────────────────────────────
      const allGames: Omit<SeasonGameRecord, "claimedBy">[] = [];
      for (const league of leagues) {
        if (league.teamIds.length < 2) continue;
        const { games } = generateSchedule({
          masterSeed,
          teamIds: league.teamIds,
          gamesPerTeam,
          seriesLength,
          seasonId,
          seasonTeamIdByCustomTeamId,
        });
        allGames.push(...games);
      }

      // ── 3. Update customTeams.activeLeagueIds (sanctioned) ──────────────
      for (const customTeamId of allCustomTeamIds) {
        await appendActiveLeagueId(db, customTeamId, seasonId);
      }

      // ── 4. Persist season teams ──────────────────────────────────────────
      await db.seasonTeams.bulkInsert(seasonTeamDocs);

      // ── 5. Persist season games ──────────────────────────────────────────
      const gameDocs: SeasonGameRecord[] = allGames.map((g) => ({ ...g, claimedBy: null }));
      await db.seasonGames.bulkInsert(gameDocs);

      // ── 5b. Initialize seasonPlayerState for every pitcher on every team ──
      // Fatigue tracking in recordResult skips entirely when no player-state
      // docs exist. Pre-populate all pitchers at season-start so SP rotation
      // and RP availability progress from the very first game day.
      const playerStateDocs: SeasonPlayerStateRecord[] = [];
      for (const teamDoc of seasonTeamDocs) {
        const rosterSnap = teamDoc.rosterSnapshot as {
          pitchers?: Array<{ id: string }>;
        };
        for (const pitcher of rosterSnap.pitchers ?? []) {
          playerStateDocs.push({
            id: `${seasonId}:${teamDoc.id}:${pitcher.id}`,
            seasonId,
            seasonTeamId: teamDoc.id,
            playerId: pitcher.id,
            pitcherDaysRest: 3,
            pitcherAvailability: 1.0,
            pitcherStartsThisSeason: 0,
          });
        }
      }
      if (playerStateDocs.length > 0) {
        await db.seasonPlayerState.bulkInsert(playerStateDocs);
      }

      // ── 6. Upsert season header (last — reliable "fully initialised" signal)
      const seasonDoc: SeasonRecord = {
        id: seasonId,
        name,
        status: "active",
        createdAt: now,
        completedAt: null,
        preset,
        seasonLength,
        masterSeed,
        leagues: leagueRecords,
        currentGameDay: 0,
        rulesetVersion: CURRENT_RULESET_VERSION,
        userCustomTeamId: userCustomTeamId ?? null,
      };
      await db.seasons.upsert(seasonDoc);

      return seasonDoc;
    },

    /**
     * Quick-start: auto-generates `autogenOptions.count` teams, upserts them
     * into the customTeams collection, then calls createSeason with one league
     * containing all generated teams.
     */
    async quickStart(input: QuickStartInput): Promise<SeasonRecord> {
      const { masterSeed, dhEnabled, autogenOptions, autogenSeed, seasonName } = input;
      const db = await getDbFn();

      // Use the caller-supplied autogenSeed when provided; otherwise derive a
      // stable sub-seed from the master seed so the same masterSeed always
      // produces the same teams when autogenSeed is omitted.
      const autogenSubSeed = autogenSeed ?? fnv1a(`${masterSeed}:autogen:qs`);

      const generated = generateLeagueTeams({
        count: autogenOptions.count,
        theme: autogenOptions.theme,
        parity: autogenOptions.parity,
        masterSeed,
        autogenSubSeed,
        rosterMinimums: {
          lineup: 9,
          bench: 3,
          startingPitchers: 5,
          reliefPitchers: 3,
        },
        idFactory: { teamId: () => generateTeamId() },
      });

      const teamIds = await saveGeneratedTeams(db, generated);

      // Create a single league spanning all generated teams.
      const leagueId = fnv1a(`${masterSeed}:league:0`);

      return store.createSeason({
        name: seasonNameOr(seasonName, QUICK_START_SEASON_NAME),
        masterSeed,
        preset: "mini",
        seasonLength: "sprint",
        leagues: [
          {
            id: leagueId,
            name: "Quick Start League",
            teamIds,
            dhEnabled,
          },
        ],
      });
    },

    /** Changes a season's name, also after it has ended. An empty name is refused. */
    async renameSeason(seasonId: string, newName: string): Promise<void> {
      const name = newName.trim();
      if (!name) throw new Error("A season needs a name.");
      const db = await getDbFn();
      const doc = await db.seasons.findOne(seasonId).exec();
      if (!doc) throw new Error(`Season not found: ${seasonId}`);
      await patchStored(doc, { name });
    },

    /**
     * Advances the season by simulating all games up to the user's next game.
     * Delegates entirely to `advanceToUserGame` — no PRNG manipulation here.
     */
    async advanceSeason(input: AdvanceSeasonInput): Promise<AdvanceSeasonResult> {
      const { seasonId, userSeasonTeamId } = input;

      return playInTurn(seasonId, async (db) => {
        const { nextGameId, gamesSimulated } = await advanceToUserGame({
          seasonId,
          userSeasonTeamId,
        });
        const seasonComplete =
          nextGameId === null && (await completeSeasonIfFinished(db, seasonId));
        return { nextGameId, gamesSimulated, seasonComplete };
      });
    },

    /** Plays one game without a screen. It must be a game of the current day. */
    async simulateGame(seasonId: string, seasonGameId: string): Promise<HeadlessGameOutcome> {
      return playInTurn(seasonId, async (db) =>
        (await isSeasonActive(db, seasonId))
          ? runHeadlessGame({ seasonGameId, claimToken: nanoid(12) })
          : { status: "not_found" },
      );
    },

    /**
     * Records the result of a completed game. Idempotent: if the game is
     * already "completed", returns immediately without writing.
     * Calls computePitcherFatigueUpdates after persisting the result.
     */
    async recordResult(input: RecordResultInput): Promise<void> {
      const { seasonGameId, boxscore } = input;
      const db = await getDbFn();

      const gameDoc = await db.seasonGames.findOne(seasonGameId).exec();
      if (!gameDoc) return;

      const game = gameDoc.toJSON() as unknown as SeasonGameRecord;

      // Idempotent guard — no-op if already completed.
      if (game.status === "completed") return;

      // Persist game result.
      await gameDoc.patch({
        status: "completed",
        boxscore: boxscore as unknown as Record<string, unknown>,
        completedAt: Date.now(),
      });

      // Load player states for both teams.
      const allPlayerStates = (
        await db.seasonPlayerState
          .find({
            selector: {
              seasonId: game.seasonId,
              seasonTeamId: { $in: [game.homeSeasonTeamId, game.awaySeasonTeamId] },
            },
          })
          .exec()
      ).map((d) => d.toJSON() as unknown as SeasonPlayerStateRecord);

      if (allPlayerStates.length === 0) return;

      // Load roster snapshots for both teams.
      const teamDocs = await db.seasonTeams
        .find({
          selector: { id: { $in: [game.homeSeasonTeamId, game.awaySeasonTeamId] } },
        })
        .exec();

      const rosterSnapshotBySeasonTeamId: Record<string, Record<string, unknown>> = {};
      for (const td of teamDocs) {
        const t = td.toJSON() as unknown as SeasonTeamRecord;
        rosterSnapshotBySeasonTeamId[t.id] = t.rosterSnapshot;
      }

      // Extract starter pitcher IDs from the stored boxscore if present.
      const fullBoxscore = boxscore as unknown as Record<string, unknown>;
      const winnerStartingPitcherId =
        typeof fullBoxscore["winnerStartingPitcherId"] === "string"
          ? fullBoxscore["winnerStartingPitcherId"]
          : "";
      const loserStartingPitcherId =
        typeof fullBoxscore["loserStartingPitcherId"] === "string"
          ? fullBoxscore["loserStartingPitcherId"]
          : "";

      // Retrieve the stored season for rulesetVersion.
      const seasonDoc = await db.seasons.findOne(game.seasonId).exec();
      const rulesetVersion = seasonDoc
        ? ((seasonDoc.toJSON() as unknown as SeasonRecord).rulesetVersion ??
          CURRENT_RULESET_VERSION)
        : CURRENT_RULESET_VERSION;

      const patches = computePitcherFatigueUpdates({
        seasonId: game.seasonId,
        rulesetVersion,
        startingPitcherIds: [winnerStartingPitcherId, loserStartingPitcherId],
        allPlayerStates,
        rosterSnapshotBySeasonTeamId,
      });

      // Bulk-upsert fatigue patches.
      if (patches.length > 0) {
        await db.seasonPlayerState.bulkUpsert(
          patches.map((p) => ({
            ...(allPlayerStates.find((s) => s.id === p.id) ?? {}),
            ...p,
          })),
        );
      }
    },

    /** Returns the active season (the first one found), or null. */
    async getActiveSeason(): Promise<SeasonRecord | null> {
      const db = await getDbFn();
      const docs = await db.seasons.find({ selector: { status: "active" } }).exec();
      if (docs.length === 0) return null;
      return docs[0].toJSON() as unknown as SeasonRecord;
    },

    /**
     * Simulates all scheduled games for the current game day.
     *
     * Games are run headlessly in id-ASC order (same deterministic order as
     * advanceToUserGame). When all games for the day are complete, `playDay` moves
     * `seasons.currentGameDay` on, and after the final day it crowns the champion and
     * sets the status to "complete".
     *
     * Safe to call when the season is already complete — returns immediately
     * with `{ gamesSimulated: 0, seasonComplete: true }`.
     */
    async simulateNextDay(seasonId: string): Promise<SimulateNextDayResult> {
      return playInTurn(seasonId, async (db) => {
        const seasonDoc = await db.seasons.findOne(seasonId).exec();
        if (!seasonDoc) return { gamesSimulated: 0, seasonComplete: false };

        const season = seasonDoc.toJSON() as unknown as SeasonRecord;

        // Fast-path: season already finished.
        if (season.status !== "active") {
          return { gamesSimulated: 0, seasonComplete: season.status === "complete" };
        }

        return playDay(db, { seasonId, gameDay: season.currentGameDay });
      });
    },

    /**
     * Plays the coming days of a season, or all that are left, also the games of the team the
     * player manages. It takes its turn a day at a time, so nothing else waits for all of it.
     *
     * Every game counts as soon as it is played, so stopping it, or closing the app, loses none.
     */
    async playAhead(input: PlayAheadInput): Promise<{ gamesSimulated: number }> {
      const { seasonId, days = Infinity, signal, onProgress } = input;
      let played = 0;
      let lastDay: number | null = null;

      const playNextDay = async (db: BallgameDb): Promise<"more" | "done"> => {
        if (!(await isSeasonActive(db, seasonId))) return "done";
        const games = await readStored<SeasonGameRecord>(db.seasonGames, { seasonId });
        const left = games.filter(({ status }) => status !== "completed");
        const gameDay = Math.min(...left.map((game) => game.gameDay));
        lastDay ??= gameDay + days - 1;
        const end = lastDay;
        if (left.length === 0 || gameDay > end) return "done";

        const total = played + left.filter((game) => game.gameDay <= end).length;
        onProgress?.({ played, total });
        const { gamesSimulated, seasonComplete } = await playDay(db, {
          seasonId,
          gameDay,
          signal,
          onGamePlayed: () => onProgress?.({ played: ++played, total }),
        });
        if (seasonComplete || signal?.aborted) return "done";
        if (gamesSimulated === 0 && (await isSeasonActive(db, seasonId))) {
          throw new Error("The next games could not be played. Please try again.");
        }
        return "more";
      };

      let goOn = !signal?.aborted;
      for (let alreadySettled = false; goOn; alreadySettled = true) {
        const next = await playInTurn(seasonId, playNextDay, { alreadySettled });
        goOn = next === "more" && !signal?.aborted;
      }
      return { gamesSimulated: played };
    },

    /** Returns all season team records for a given season. */
    async getSeasonTeams(seasonId: string): Promise<SeasonTeamRecord[]> {
      const db = await getDbFn();
      const docs = await db.seasonTeams.find({ selector: { seasonId } }).exec();
      return docs.map((d) => d.toJSON() as unknown as SeasonTeamRecord);
    },

    /**
     * Returns all season game records for a season, optionally filtered by
     * status.
     */
    async getSeasonGames(
      seasonId: string,
      status?: SeasonGameRecord["status"],
    ): Promise<SeasonGameRecord[]> {
      const db = await getDbFn();
      const selector: Record<string, unknown> = { seasonId };
      if (status !== undefined) selector["status"] = status;
      const docs = await db.seasonGames.find({ selector }).exec();
      return docs.map((d) => d.toJSON() as unknown as SeasonGameRecord);
    },
  };

  return store;
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------

/** Default LeagueStore backed by the IndexedDB singleton. */
export const LeagueStore = buildStore(getDb);

/**
 * Factory for creating a LeagueStore with a custom db getter.
 * Use this in tests to inject a fresh in-memory database.
 */
export const makeLeagueStore = (getDbFn: () => Promise<BallgameDb>) => buildStore(getDbFn);

// Re-export named functions for direct call-site ergonomics.
export const {
  createSeason,
  quickStart,
  advanceSeason,
  playAhead,
  recordResult,
  renameSeason,
  simulateGame,
  simulateNextDay,
  getActiveSeason,
  getSeasonTeams,
  getSeasonGames,
} = LeagueStore;
