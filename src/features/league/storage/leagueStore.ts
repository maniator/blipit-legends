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
import {
  autogenVersionFor,
  CURRENT_RULESET_VERSION,
  dealSeasonTeamIds,
  type DivisionSetup,
  divisionsOf,
  drawDivisions,
  findSeasonFormat,
  isPlayoffGame,
  MEASUREMENT_EFFECTS_RULESET,
  nextInLine,
  playoffFormatFor,
  type SeasonDivision,
  type SeasonLine,
  seasonsOfSameLeague,
  sharedNameReason,
} from "@blipit/league";
import { saveGeneratedTeams } from "@feat/customTeams/storage/generatedTeams";
import type { AutogenParity, AutogenTheme } from "@feat/league/autogen/generateLeagueTeams";
import { generateSeasonTeams } from "@feat/league/autogen/generateSeasonTeams";
import { generateSchedule } from "@feat/league/schedule/generateSchedule";
import { advanceToUserGame } from "@feat/league/sim/advanceToUserGame";
import { playDay } from "@feat/league/sim/playDay";
import { resetStaleInProgressGames } from "@feat/league/sim/resetStaleGames";
import type { HeadlessGameOutcome } from "@feat/league/sim/runHeadlessGame";
import { runHeadlessGame } from "@feat/league/sim/runHeadlessGame";
import { computePitcherFatigueUpdates } from "@feat/league/sim/updatePitcherFatigue";
import { findPlayingTeams } from "@feat/league/storage/playingTeams";
import { storedRosters, storedTeams } from "@feat/league/storage/storedTeams";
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
import {
  nextSeasonName,
  QUICK_START_SEASON_NAME,
  seasonNameOr,
} from "@feat/league/utils/seasonName";
import { settleSeason } from "@feat/league/utils/settleSeason";
import { playerWeightKg } from "@shared/utils/playerMeasurements";
import { nanoid } from "nanoid";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import { generateSeasonId, generateSeasonTeamId, generateSeed } from "@storage/generateId";
import { fnv1a } from "@storage/hash";
import { SANCTIONED_WRITE_CTX, withSanctionedCustomTeamWrite } from "@storage/sanctionedWrite";
import type { TeamPlayer, TeamRecord } from "@storage/types";

/** Keep appearance out of season rosters, but retain measurements used by their ruleset. */
const withoutAppearance = (players: readonly TeamPlayer[] = []) =>
  players.map(({ look, ...player }) => ({
    ...player,
    ...(CURRENT_RULESET_VERSION >= MEASUREMENT_EFFECTS_RULESET &&
      look && {
        look: {
          height: look.height,
          weightKg: playerWeightKg(look),
        },
      }),
  }));

/**
 * What a team is put in order by. The ID of a generated team is random, so it goes by its recipe and
 * its name in there instead: the same seed then gives the same schedule on another device too.
 */
const orderKeyOf = ({ id, autogen, city, abbreviation }: TeamRecord): string =>
  autogen ? JSON.stringify([autogen.baseSeed, city, abbreviation, id]) : id;

// ---------------------------------------------------------------------------
// Input / Output types
// ---------------------------------------------------------------------------

export interface CreateSeasonInput {
  name: string;
  masterSeed: string;
  preset: SeasonRecord["preset"];
  seasonLength: SeasonRecord["seasonLength"];
  leagues: Array<{
    id: string;
    name: string;
    teamIds: string[];
    dhEnabled: boolean;
  }>;
  /** Left out, a format with divisions draws them, and its two leagues, from all the teams. */
  divisions?: SeasonDivision[];
  /** What the player changed about that draw: who is in which division, and the names. */
  divisionSetup?: DivisionSetup;
  /** The custom team ID the user will manage. Null means observer mode. */
  userCustomTeamId?: string | null;
  /** Which season of its league this is. Left out for the first one. */
  line?: SeasonLine;
  /** The playoffs the player wants. Left out, or in a season too small for them, it's the final. */
  playoffFormat?: string | null;
}

export interface QuickStartInput {
  masterSeed: string;
  dhEnabled: boolean;
  /** What the player called the season. Left out or empty, it gets a standard name. */
  seasonName?: string;
  /** Optional explicit seed for autogen team generation. Defaults to fnv1a(masterSeed+":autogen:qs"). */
  autogenSeed?: string;
  /** Left out, a short season of eight teams. */
  format?: Pick<SeasonRecord, "preset" | "seasonLength">;
  autogenOptions: {
    count: number;
    theme: AutogenTheme;
    parity: AutogenParity;
  };
  /** Only for a format with divisions. The generated teams are counted from 0. */
  divisionSetup?: DivisionSetup;
  /** Which of the generated teams the player manages, counted from 0. Null means just watching. */
  managedTeamIndex?: number | null;
  /** See `CreateSeasonInput`. */
  playoffFormat?: string | null;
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
  /** Whether to play the playoffs too, up to the title. */
  withPlayoffs?: boolean;
  /** Aborting it stops after the game that is being played. */
  signal?: AbortSignal;
  onProgress?: (progress: PlayAheadProgress) => void;
}

export interface SimulatePlayoffsInput {
  seasonId: string;
  /** The team whose games are left alone. Left out, every game is played. */
  seasonTeamId?: string;
  /** Whether it stops once the games of the next day are over. */
  oneDay?: boolean;
  /** Aborting it stops after the game that is being played. */
  signal?: AbortSignal;
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

type GetDb = () => Promise<BallgameDb>;

/** @throws When teams of the season were deleted since, or lost their players, with their names. */
async function assertTeamsCanPlayOn(db: BallgameDb, season: SeasonRecord): Promise<void> {
  const teamIds = season.leagues.flatMap((league) => league.teamIds);
  const [teams, rosters] = await Promise.all([
    storedTeams(db, teamIds),
    storedRosters(db, teamIds),
  ]);
  const missingIds = teamIds.filter((id) => {
    const roster = rosters.get(id);
    return !teams.has(id) || !roster?.lineup.length || !roster.pitchers.length;
  });
  if (missingIds.length === 0) return;

  const seasonTeams = await readStored<SeasonTeamRecord>(db.seasonTeams, { seasonId: season.id });
  const names = missingIds.map((id) => {
    const team = seasonTeams.find(({ customTeamId }) => customTeamId === id);
    return typeof team?.rosterSnapshot.name === "string" ? team.rosterSnapshot.name : "A team";
  });
  throw new Error(
    `These teams were deleted or have no players, so this league can't go on: ${names.join(", ")}. ` +
      "Start a new league to choose other teams.",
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
      // From the stored team: another tab may have changed it since this one read it.
      await patchStored(doc, ({ activeLeagueIds = [] }) => ({
        activeLeagueIds: [...new Set([...activeLeagueIds, seasonId])],
      }));
    });
  }

  /**
   * Creates a full season with schedule + team enrollments in one batch.
   *
   * Write order (minimises partial-write window):
   *   1. customTeams.activeLeagueIds (sanctioned patch per team)
   *   2. seasonTeams bulkInsert
   *   3. seasonGames bulkInsert
   *   4. seasons upsert — last, so status="active" is a reliable init signal
   *
   * The caller holds the season lock.
   *
   * @throws When one of the teams is playing in another season.
   */
  async function writeSeason(db: BallgameDb, input: CreateSeasonInput): Promise<SeasonRecord> {
    const { name, preset, seasonLength, userCustomTeamId, line, playoffFormat } = input;
    // A space that slipped in while typing must not make another season.
    const masterSeed = input.masterSeed.trim();
    const format = findSeasonFormat(preset, seasonLength);
    if (!format) throw new Error(`Unsupported season: ${preset}/${seasonLength}`);
    const { gamesPerTeam, seriesLength } = format;

    const allCustomTeamIds = input.leagues.flatMap((l) => l.teamIds);
    if (format.hasDivisions && allCustomTeamIds.length !== format.teams) {
      throw new Error(`This season needs ${format.teams} teams, not ${allCustomTeamIds.length}.`);
    }
    const { leagues, divisions } =
      format.hasDivisions && !input.divisions
        ? drawDivisions(allCustomTeamIds, {
            masterSeed,
            dhEnabled: input.leagues[0].dhEnabled,
            setup: input.divisionSetup,
          })
        : input;
    const sharedName = divisions && sharedNameReason({ leagues, divisions });
    if (sharedName) throw new Error(sharedName);
    const teams = await storedTeams(db, allCustomTeamIds);
    const problem = missingTeamsReason(allCustomTeamIds.map((id) => ({ exists: teams.has(id) })));
    if (problem) throw new Error(problem);
    const { problem: playingProblem } = await findPlayingTeams(db, allCustomTeamIds);
    if (playingProblem) throw new Error(playingProblem);
    const rosters = await storedRosters(db, allCustomTeamIds);

    const seasonId = generateSeasonId();
    const now = Date.now();

    // ── 1. Build season team records and ID map ──────────────────────────
    const seasonTeamDocs: SeasonTeamRecord[] = [];
    // Their order must not depend on when they were picked, or on IDs that are random.
    const inOrder = [...allCustomTeamIds].sort((a, b) => {
      const [keyA, keyB] = [a, b].map((id) => orderKeyOf(teams.get(id)!));
      return keyA < keyB ? -1 : 1;
    });
    const newIds = dealSeasonTeamIds(
      inOrder.map(() => generateSeasonTeamId()),
      masterSeed,
    );

    // seasonTeamIdByCustomTeamId for schedule generation
    const seasonTeamIdByCustomTeamId: Record<string, string> = {};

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
        const team = teams.get(customTeamId);
        const roster = rosters.get(customTeamId);
        const rosterSnapshot: Record<string, unknown> = {};
        if (team && roster) {
          rosterSnapshot["id"] = team.id;
          rosterSnapshot["name"] = team.name;
          rosterSnapshot["abbreviation"] = team.abbreviation;
          rosterSnapshot["city"] = team.city;
          rosterSnapshot["nickname"] = team.nickname;
          rosterSnapshot["slug"] = team.slug;
          rosterSnapshot["lineup"] = withoutAppearance(roster.lineup);
          rosterSnapshot["bench"] = withoutAppearance(roster.bench);
          rosterSnapshot["pitchers"] = withoutAppearance(roster.pitchers);
        }

        const seasonTeamId = newIds[inOrder.indexOf(customTeamId)];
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
    for (const [i, league] of leagues.entries()) {
      if (league.teamIds.length < 2) continue;
      const { games } = generateSchedule({
        masterSeed,
        leagueIndex: i,
        rulesetVersion: CURRENT_RULESET_VERSION,
        teamIds: inOrder.filter((id) => league.teamIds.includes(id)),
        divisions: divisions
          ?.filter(({ leagueId }) => leagueId === league.id)
          .map(({ teamIds }) => teamIds),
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
      playoffFormat: playoffFormatFor(leagues, playoffFormat),
      ...((line || divisions) && {
        featureFlags: { ...(line && { line }), ...(divisions && { divisions }) },
      }),
    };
    await db.seasons.upsert(seasonDoc);

    return seasonDoc;
  }

  const store = {
    /**
     * Starts a season with teams that are saved already. Several seasons can be active, but no team
     * can play in two of them.
     */
    async createSeason(input: CreateSeasonInput): Promise<SeasonRecord> {
      return withSeasonLock(async () => {
        const db = await getDbFn();
        return writeSeason(db, input);
      });
    },

    /**
     * Quick-start: auto-generates `autogenOptions.count` teams, upserts them
     * into the customTeams collection, then creates a season with all of them. They are in one
     * league, unless the format has divisions.
     */
    async quickStart(input: QuickStartInput): Promise<SeasonRecord> {
      const { dhEnabled, autogenOptions, autogenSeed, seasonName, managedTeamIndex } = input;
      const masterSeed = input.masterSeed.trim();
      const format = input.format ?? { preset: "mini", seasonLength: "sprint" };
      return withSeasonLock(async () => {
        const db = await getDbFn();
        // Use the caller-supplied autogenSeed when provided; otherwise derive a
        // stable sub-seed from the master seed so the same masterSeed always
        // produces the same teams when autogenSeed is omitted.
        const autogenSubSeed = autogenSeed ?? fnv1a(`${masterSeed}:autogen:qs`);

        const generated = generateSeasonTeams({
          ...autogenOptions,
          masterSeed,
          autogenSubSeed,
          version: autogenVersionFor(autogenOptions.count),
        });

        const teamIds = await saveGeneratedTeams(db, generated);

        // A single league spanning all generated teams. A format with divisions splits it.
        const leagueId = fnv1a(`${masterSeed}:league:0`);

        return writeSeason(db, {
          name: seasonNameOr(seasonName, QUICK_START_SEASON_NAME),
          masterSeed,
          ...format,
          leagues: [
            {
              id: leagueId,
              name: "Quick Start League",
              teamIds,
              dhEnabled,
            },
          ],
          divisionSetup: input.divisionSetup,
          userCustomTeamId: managedTeamIndex == null ? null : teamIds[managedTeamIndex],
          playoffFormat: input.playoffFormat,
        });
      });
    },

    /**
     * Starts the next season of a league: the same teams with their rosters as they are now, the
     * same managed team, divisions, length, playoffs and designated hitter rule, and a new schedule.
     * It gets the newest ruleset.
     *
     * @param seasonId Any season of the league.
     */
    async playNextSeason(seasonId: string): Promise<SeasonRecord> {
      // One at a time and from the disk, so that two tabs or two taps don't start two seasons.
      return withSeasonLock(async () => {
        const db = await getDbFn();
        const seasons = await readStored<SeasonRecord>(db.seasons, {});
        const season = seasons.find(({ id }) => id === seasonId);
        if (!season) throw new Error("This season no longer exists.");
        const isPlaying = seasonsOfSameLeague(season, seasons).some((s) => s.status === "active");
        if (isPlaying) throw new Error("This league is playing already. Finish that season first.");
        const next = nextInLine(season, seasons);
        if (!next) throw new Error("Finish this season before you start the next one.");
        const { after, line } = next;

        await assertTeamsCanPlayOn(db, after);
        const divisions = divisionsOf(after);
        return writeSeason(db, {
          name: nextSeasonName(after.name, line.number),
          masterSeed: generateSeed(),
          preset: after.preset,
          seasonLength: after.seasonLength,
          leagues: after.leagues,
          ...(divisions.length > 0 && { divisions }),
          userCustomTeamId: after.userCustomTeamId,
          line,
          playoffFormat: after.playoffFormat,
        });
      });
    },

    /**
     * Gives the player a team to manage in a season they were only watching. It stays theirs
     * until the season ends.
     */
    async manageTeam(seasonId: string, seasonTeamId: string): Promise<void> {
      const db = await getDbFn();
      const season = await db.seasons.findOne(seasonId).exec();
      const team = await db.seasonTeams.findOne(seasonTeamId).exec();
      if (!season || team?.seasonId !== seasonId) {
        throw new Error(`Team ${seasonTeamId} is not in season ${seasonId}`);
      }
      // Not while games are being simulated, which could include one of this team's.
      const isSaved = await withSeasonLock(() =>
        patchStored(
          season,
          { userCustomTeamId: team.customTeamId },
          ({ status, userCustomTeamId }) => status === "active" && !userCustomTeamId,
        ),
      );
      if (!isSaved) {
        throw new Error("This season is over or has a managed team. Reload the page to go on.");
      }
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
        ? ((seasonDoc.toJSON() as unknown as SeasonRecord).rulesetVersion ?? 1)
        : 1;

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

    /** One of the active seasons, or null when none is being played. */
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

        // Another tab may just have played the last regular day.
        const today = await readStored<SeasonGameRecord>(db.seasonGames, {
          seasonId,
          gameDay: season.currentGameDay,
        });
        if (today.some(isPlayoffGame)) return { gamesSimulated: 0, seasonComplete: false };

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
      const { seasonId, days = Infinity, withPlayoffs = false, signal, onProgress } = input;
      let played = 0;
      let lastDay: number | null = null;

      const playNextDay = async (db: BallgameDb): Promise<"more" | "done"> => {
        if (!(await isSeasonActive(db, seasonId))) return "done";
        const games = await readStored<SeasonGameRecord>(db.seasonGames, { seasonId });
        // Nobody skips the final by accident: it is played from the season page, game by game.
        const left = games.filter(
          (game) => game.status !== "completed" && (withPlayoffs || !isPlayoffGame(game)),
        );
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
          onGamePlayed: () => {
            played++;
            onProgress?.({ played, total });
          },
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

    /**
     * Plays the playoff games of the other teams, day by day, until only a game of this team is
     * left on a day, or for one day. Stops at the first game that can't be played.
     */
    async simulatePlayoffs(input: SimulatePlayoffsInput): Promise<void> {
      const { seasonId, seasonTeamId, oneDay = false, signal } = input;
      let lastDay = Infinity;
      const nextOther = async (): Promise<SeasonGameRecord | undefined> => {
        const left = (
          await readStored<SeasonGameRecord>((await getDbFn()).seasonGames, { seasonId })
        ).filter((game) => isPlayoffGame(game) && game.status !== "completed");
        const today = Math.min(...left.map(({ gameDay }) => gameDay));
        if (today > lastDay) return undefined;
        if (oneDay) lastDay = today;
        return left.find(
          ({ gameDay, homeSeasonTeamId, awaySeasonTeamId }) =>
            gameDay === today &&
            homeSeasonTeamId !== seasonTeamId &&
            awaySeasonTeamId !== seasonTeamId,
        );
      };
      while (!signal?.aborted) {
        const game = await nextOther();
        if (!game) return;
        const { status } = await store.simulateGame(seasonId, game.id);
        if (status !== "completed" && status !== "already_complete") {
          throw new Error("The next game could not be played. Please try again.");
        }
      }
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
  playNextSeason,
  advanceSeason,
  playAhead,
  recordResult,
  renameSeason,
  simulateGame,
  simulateNextDay,
  simulatePlayoffs,
  getActiveSeason,
  getSeasonTeams,
  manageTeam,
  getSeasonGames,
} = LeagueStore;
