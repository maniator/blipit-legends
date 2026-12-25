import {
  parseTeamJersey,
  seasonByPlayingTeam,
  type SeasonRecord,
  withRemappedLine,
} from "@blipit/league";
import { withNameLowercase } from "@feat/customTeams/storage/customTeamNameIndex";
import {
  ENGINE_EXPORT_VERSION,
  exportEngineGame,
  findCarriedFrom,
  forgetCarriedAt,
  listEngineSaves,
  readEngineGameFile,
  removeEngineGame,
  storeEngineGameFile,
} from "@feat/engineGames/storage/engineSaves";
import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import { generateSaveId } from "@storage/generateId";
import { fnv1a } from "@storage/hash";
import { findStoredDocs, readStoredDocs, removeStoredDoc } from "@storage/storedDocs";
import type {
  EventRecord,
  GameEvent,
  GameSetup,
  ProgressSummary,
  RxdbExportedSave,
  SaveRecord,
  TeamRecord,
  V2BundleHeader,
} from "@storage/types";

import { canonicalJSON } from "./canonicalJSON";
import { lastPlayedFirst, saveToReplace } from "./saveLimit";
import { forgetStartedGame } from "./startedGame";
import type { V2BundleCollections } from "./types";

// DOC_SCHEMA_VERSION is the schemaVersion field on SaveRecord/EventRecord rows —
// it is independent of the RxDB collection schema version (saves collection is v2).
const DOC_SCHEMA_VERSION = 1;
const RXDB_EXPORT_VERSION = 1 as const;
const RXDB_EXPORT_KEY = "ballgame:rxdb:v1";
export const RXDB_EXPORT_VERSION_V2 = 2 as const;
export const RXDB_EXPORT_KEY_V2 = "ballgame:rxdb:v2";

/** localStorage key for the import-in-progress tombstone. */
const IMPORT_IN_PROGRESS_KEY = "ballgame:import-in-progress:v1";
/** localStorage key for the epoch ms timestamp when the interrupted import started. */
const IMPORT_STARTED_AT_KEY_PREFIX = "ballgame:import-started-at:";

type GetDb = () => Promise<BallgameDb>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Validate event records from an imported save bundle.
 *
 * Checks that every entry is a well-typed object whose `saveId` matches the
 * parent save, whose `id` matches the `${saveId}:${idx}` pattern, and that
 * all indices are non-negative, unique, and form a contiguous sequence starting
 * at 0. Throws a descriptive Error on the first violation.
 *
 * @returns A sorted (ascending by `idx`) array of validated EventRecord objects.
 */
const validateImportedEvents = (events: unknown, saveId: string): EventRecord[] => {
  if (!Array.isArray(events)) throw new Error("Invalid save data: events must be an array");

  const seenIdx = new Set<number>();
  const seenIds = new Set<string>();
  const eventRecords: EventRecord[] = [];

  for (const event of events) {
    if (!isRecord(event)) throw new Error("Invalid save data: event entries must be objects");
    const { id, saveId: eventSaveId, idx, at, type, payload, ts, schemaVersion } = event;
    if (
      typeof id !== "string" ||
      eventSaveId !== saveId ||
      !Number.isInteger(idx) ||
      (idx as number) < 0 ||
      typeof at !== "number" ||
      typeof type !== "string" ||
      !isRecord(payload) ||
      typeof ts !== "number" ||
      typeof schemaVersion !== "number"
    ) {
      throw new Error("Invalid save data: event log is malformed");
    }
    if (id !== `${saveId}:${idx}`) {
      throw new Error("Invalid save data: event id does not match save and index");
    }
    if (seenIdx.has(idx as number) || seenIds.has(id)) {
      throw new Error("Invalid save data: duplicate event log entry");
    }
    seenIdx.add(idx as number);
    seenIds.add(id);
    eventRecords.push(event as unknown as EventRecord);
  }

  for (let idx = 0; idx < eventRecords.length; idx++) {
    if (!seenIdx.has(idx))
      throw new Error("Invalid save data: event log indices must be contiguous");
  }

  return eventRecords.sort((a, b) => a.idx - b.idx);
};

type NewSaveMeta = { name?: string; id?: string };

function buildStore(getDbFn: GetDb) {
  // Per-save promise chain: serializes all appendEvents calls for the same save
  // so index allocation never races even under rapid fire-and-forget writes.
  const appendQueues = new Map<string, Promise<void>>();

  // Per-save monotonic next-index counter.  Set to 0 on createSave (new save
  // has no events yet) and incremented synchronously inside the queue chain so
  // overlapping batches always get distinct, gapless indices.  Cleared on
  // deleteSave / importRxdbSave to force a DB-query re-initialization if the
  // save is ever reused from a different store instance (e.g. after import).
  const nextIdxMap = new Map<string, number>();

  // Making, updating and deleting saves happens one at a time. Two at once would push out the same
  // oldest save, or fail on each other's write. A failed write doesn't hold up the next one, which
  // is why this doesn't use RxDB's incremental writes: after one failure those never run again.
  let lastWrite: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(write: () => Promise<T>): Promise<T> => {
    const result = lastWrite.then(write, write);
    lastWrite = result;
    return result;
  };

  /**
   * Deletes the save played longest ago when there is no room for another, on either engine.
   *
   * @param newId The save to make room for, if it is stored already.
   */
  const makeRoom = async (db: BallgameDb, newId?: string): Promise<void> => {
    const all = [
      ...(await findStoredDocs<SaveRecord>(db.saves, {})),
      ...(await listEngineSaves(db)),
    ];
    const oldest = saveToReplace(all.filter(({ id }) => id !== newId));
    if (oldest) await removeSave(db, oldest.id);
  };

  const removeEvents = async (db: BallgameDb, saveId: string): Promise<void> => {
    const events = await findStoredDocs<EventRecord>(db.events, { saveId });
    await Promise.all(events.map(({ id }) => removeStoredDoc(db.events, id, { payload: {} })));
  };
  /** A list on the screen can still name a save that has moved to the new engine since. */
  const currentIdOf = async (db: BallgameDb, saveId: string): Promise<string> => {
    const isThere =
      (await readStoredDocs(db.saves, [saveId])).length > 0 ||
      (await readStoredDocs(db.engineGames, [saveId])).length > 0;
    return isThere ? saveId : ((await findCarriedFrom(db, saveId))[0]?.id ?? saveId);
  };
  const removeClassicSave = async (db: BallgameDb, saveId: string): Promise<void> => {
    nextIdxMap.delete(saveId);
    appendQueues.delete(saveId);
    // Goes by the disk: another tab may have played on or deleted it, which this one hasn't heard.
    await removeStoredDoc(db.saves, saveId, {});
    await removeEvents(db, saveId);
  };
  const removeSave = async (db: BallgameDb, saveId: string): Promise<void> => {
    await removeClassicSave(db, saveId);
    await removeEngineGame(db, saveId);
  };

  const writeNewSave = async (
    setup: GameSetup,
    id: string,
    meta?: NewSaveMeta,
  ): Promise<string> => {
    const db = await getDbFn();
    const now = Date.now();
    // A game that is started again after a reload keeps the save it may already have.
    if (meta?.id && (await db.saves.findOne(id).exec())) return id;

    // Enforce max-saves rule: evict the oldest save before inserting a new one.
    // The UI warns about this beforehand (SaveLimitNotice, useSavesModal).
    await makeRoom(db);
    const doc: SaveRecord = {
      id,
      name: meta?.name ?? `${setup.homeTeamId} vs ${setup.awayTeamId}`,
      seed: setup.seed,
      homeTeamId: setup.homeTeamId,
      awayTeamId: setup.awayTeamId,
      createdAt: now,
      updatedAt: now,
      // -1 is the sentinel for "not started" (no pitches persisted yet).
      progressIdx: -1,
      setup: setup.setup,
      schemaVersion: DOC_SCHEMA_VERSION,
    };
    try {
      await db.saves.insert(doc);
    } catch (err) {
      // Another tab made this save in the meantime.
      if (meta?.id && (err as { code?: string } | null)?.code === "CONFLICT") return id;
      throw err;
    }
    // New save has no events — seed counter at 0 to skip the DB-query path.
    nextIdxMap.set(id, 0);
    return id;
  };

  return {
    /**
     * Creates a new save header document.
     * @returns The generated saveId.
     * Team IDs are stored as provided and validated on import by DB existence checks.
     * GameInner sources these from customTeamToGameId() which returns team.id directly.
     */
    createSave(setup: GameSetup, meta?: NewSaveMeta): Promise<string> {
      return inTurn(() => writeNewSave(setup, meta?.id ?? generateSaveId(), meta));
    },

    /**
     * Runs `store`, which stores a new game on the new engine under this id, and then makes room
     * for it: a full device must not cost the player another save.
     *
     * @param store Returns false when it stored nothing.
     */
    storeEngineGame(id: string, store: () => Promise<boolean>): Promise<boolean> {
      return inTurn(async () => {
        const isStored = await store();
        if (!isStored) return false;
        try {
          await makeRoom(await getDbFn(), id);
        } catch (err) {
          // One save too many does no harm, and the game itself is stored.
          appLog.warn("[saveStore] could not delete the oldest save:", err);
        }
        return true;
      });
    },

    /**
     * Appends a batch of events for a save.
     * Calls are serialized per saveId via a promise queue so concurrent
     * fire-and-forget writes never produce colliding `${saveId}:${idx}` keys.
     * The in-memory counter is incremented synchronously inside the queue, so
     * the next queued batch always starts at the correct index.
     */
    async appendEvents(saveId: string, events: GameEvent[]): Promise<void> {
      if (events.length === 0) return;

      // Chain this write behind any in-progress append for the same save.
      const prev = appendQueues.get(saveId) ?? Promise.resolve();
      const thisWrite = prev.then(async () => {
        const db = await getDbFn();
        // The save was deleted, or pushed out by a newer one, while its game went on.
        if (!(await db.saves.findOne(saveId).exec())) return;

        // Initialise the counter from DB only the very first time (e.g. when
        // loading a save created by a different store instance after import).
        if (!nextIdxMap.has(saveId)) {
          const existing = await db.events
            .find({ selector: { saveId }, sort: [{ idx: "desc" }], limit: 1 })
            .exec();
          nextIdxMap.set(saveId, existing.length > 0 ? existing[0].idx + 1 : 0);
        }

        const startIdx = nextIdxMap.get(saveId)!;
        // Optimistically advance the counter so the next queued batch sees the
        // updated value immediately (writes are serialized by the queue).
        nextIdxMap.set(saveId, startIdx + events.length);

        const now = Date.now();
        const docs: EventRecord[] = events.map((ev, i) => ({
          id: `${saveId}:${startIdx + i}`,
          saveId,
          idx: startIdx + i,
          at: ev.at,
          type: ev.type,
          payload: ev.payload,
          ts: now,
          schemaVersion: DOC_SCHEMA_VERSION,
        }));

        try {
          await db.events.bulkInsert(docs);
        } catch (err) {
          // Roll back the counter so the next batch retries from the correct idx.
          nextIdxMap.set(saveId, startIdx);
          throw err;
        }
      });

      // Keep the chain alive; swallow errors so one failed batch doesn't
      // permanently break subsequent appends for this save.
      appendQueues.set(
        saveId,
        thisWrite.catch(() => {}),
      );
      return thisWrite;
    },

    /**
     * Updates the progress cursor and optional snapshot fields on a save header.
     * Silently no-ops if the save is not found (e.g. deleted between game start and
     * game over) rather than throwing, to avoid spurious console errors in that case.
     * With `unlessAhead` it also does nothing when the save already holds a later pitch.
     */
    async updateProgress(
      saveId: string,
      progressIdx: number,
      summary?: ProgressSummary,
      { unlessAhead = false }: { unlessAhead?: boolean } = {},
    ): Promise<void> {
      return inTurn(async () => {
        const db = await getDbFn();
        const doc = await db.saves.findOne(saveId).exec();
        if (!doc || (unlessAhead && doc.progressIdx > progressIdx)) return;
        await doc.patch({
          progressIdx,
          updatedAt: Date.now(),
          ...(summary?.scoreSnapshot !== undefined && { scoreSnapshot: summary.scoreSnapshot }),
          ...(summary?.inningSnapshot !== undefined && { inningSnapshot: summary.inningSnapshot }),
          ...(summary?.stateSnapshot !== undefined && { stateSnapshot: summary.stateSnapshot }),
          ...(summary?.setup !== undefined && { setup: summary.setup }),
        });
        // From here on a reload continues the save instead of starting the game again.
        if (summary?.stateSnapshot) forgetStartedGame(saveId);
      });
    },

    /**
     * Stores the game on screen anew, under its own id, after the browser erased everything. Its
     * earlier plays are lost, but it can go on from here.
     */
    async storeAgain(
      id: string,
      { name, seed }: { name: string; seed: string },
      progressIdx: number,
      summary: ProgressSummary & Required<Pick<ProgressSummary, "setup">>,
    ): Promise<void> {
      return inTurn(async () => {
        const db = await getDbFn();
        // By the disk: RxDB's memory still has the save that was erased.
        if ((await readStoredDocs(db.saves, [id])).length > 0) return;
        // The next index is counted from the plays that were stored since.
        nextIdxMap.delete(id);
        const now = Date.now();
        await db.saves.insert({
          id,
          name,
          seed,
          homeTeamId: summary.setup.homeTeam,
          awayTeamId: summary.setup.awayTeam,
          createdAt: now,
          updatedAt: now,
          progressIdx,
          schemaVersion: DOC_SCHEMA_VERSION,
          ...summary,
        });
      });
    },

    /**
     * Permanently removes a save header and all its associated event documents.
     */
    async deleteSave(saveId: string): Promise<void> {
      // Clear in-memory state first so any concurrent appendEvents call that
      // starts after this point will not resurrect a zombie event stream for
      // the deleted save.
      nextIdxMap.delete(saveId);
      appendQueues.delete(saveId);
      return inTurn(async () => {
        const db = await getDbFn();
        await removeSave(db, await currentIdOf(db, saveId));
      });
    },

    /**
     * Deletes a save of the old engine that goes on as a game on the new one, unless somebody
     * played on or deleted it since `save` was read.
     */
    deleteMovedSave({
      id,
      updatedAt,
      progressIdx,
    }: SaveRecord): Promise<"deleted" | "changed" | "gone"> {
      return inTurn(async () => {
        const db = await getDbFn();
        const look = async () => {
          const [now] = await readStoredDocs(db.saves, [id]);
          if (!now) return "gone";
          return now.updatedAt === updatedAt && now.progressIdx === progressIdx ? null : "changed";
        };
        const before = await look();
        if (before) return before;
        // The plays go first: nothing would ever delete them once the save is gone.
        await removeEvents(db, id);
        const after = await look();
        if (after) return after;
        nextIdxMap.delete(id);
        appendQueues.delete(id);
        await removeStoredDoc(db.saves, id, {});
        return "deleted";
      });
    },

    /** Returns all save headers ordered by most recently updated. */
    async listSaves(): Promise<SaveRecord[]> {
      const db = await getDbFn();
      const docs = await db.saves.find({ sort: [{ updatedAt: "desc" }] }).exec();
      const classic = docs.map((d) => d.toJSON() as unknown as SaveRecord);
      return lastPlayedFirst([...classic, ...(await listEngineSaves(db))]);
    },

    /**
     * Exports a save as a self-contained signed JSON string bundling the save
     * header and all its event documents.  The result can be shared and later
     * restored with `importRxdbSave`.
     */
    async exportRxdbSave(saveId: string): Promise<string> {
      const db = await getDbFn();
      const engineGame = await exportEngineGame(db, await currentIdOf(db, saveId));
      if (engineGame !== null) return engineGame;
      const headerDoc = await db.saves.findOne(saveId).exec();
      if (!headerDoc) throw new Error(`Save not found: ${saveId}`);
      const header = headerDoc.toJSON() as unknown as SaveRecord;
      const eventDocs = await db.events
        .find({ selector: { saveId }, sort: [{ idx: "asc" }] })
        .exec();
      const events = eventDocs.map((d) => d.toJSON() as unknown as EventRecord);
      const sig = fnv1a(RXDB_EXPORT_KEY + JSON.stringify({ header, events }));
      const payload: RxdbExportedSave = {
        version: RXDB_EXPORT_VERSION,
        appVersion: import.meta.env?.VITE_APP_VERSION,
        header,
        events,
        sig,
      };
      return JSON.stringify(payload, null, 2);
    },

    /**
     * Imports a save from a JSON string produced by `exportRxdbSave`.
     * Verifies the signature, upserts the header, and bulk-upserts the events.
     * @returns The restored SaveRecord.
     */
    async importRxdbSave(json: string): Promise<SaveRecord> {
      let parsed: unknown;
      try {
        parsed = JSON.parse(json);
      } catch {
        throw new Error("Invalid JSON");
      }
      if (!parsed || typeof parsed !== "object") throw new Error("Invalid save file");
      const bundle = parsed as Record<string, unknown>;
      const version = bundle["version"];
      if (typeof version !== "number")
        throw new Error(
          "Invalid save file: missing or unrecognized format. Please export a save from the app and try again.",
        );
      // Reject v2 bundles — they must be imported via importRxdbSaveV2.
      if (version === 2)
        throw new Error(
          "This save was created with a newer version of the app. Update first to import.",
        );
      if (version === ENGINE_EXPORT_VERSION) {
        const file = readEngineGameFile(bundle);
        return inTurn(async () => {
          // Like other imported saves, it may be one more than the limit, so nothing is deleted.
          await storeEngineGameFile(await getDbFn(), file);
          return file.save;
        });
      }
      if (version !== RXDB_EXPORT_VERSION) throw new Error(`Unsupported save version: ${version}`);
      const { header, events, sig } = bundle as unknown as Extract<
        RxdbExportedSave,
        { version: 1 }
      >;
      if (!header || typeof header !== "object" || typeof header.id !== "string")
        throw new Error("Invalid save data");
      const expectedSig = fnv1a(RXDB_EXPORT_KEY + JSON.stringify({ header, events }));
      if (sig !== expectedSig)
        throw new Error(
          "Save signature mismatch. The file may be corrupted or from a different app",
        );

      // Validate team ID fields are strings.
      if (typeof header.homeTeamId !== "string" || typeof header.awayTeamId !== "string") {
        throw new Error("Invalid save data: missing or non-string team identifiers");
      }

      // Reject saves that reference teams that don't exist locally.
      const db = await getDbFn();
      const uniqueTeamIds = [...new Set([header.homeTeamId, header.awayTeamId])];
      const teamDocs = await Promise.all(uniqueTeamIds.map((id) => db.teams.findOne(id).exec()));
      const missingCount = teamDocs.filter((d) => d === null).length;
      if (missingCount > 0) {
        const teamWord = missingCount === 1 ? "custom team" : "custom teams";
        const genericWord = missingCount === 1 ? "team" : "teams";
        throw new Error(
          `Cannot import save: ${missingCount} ${teamWord} used by this save ${missingCount === 1 ? "is" : "are"} not installed on this device. Import the missing ${genericWord} first via the Teams page, then retry the save import.`,
        );
      }

      const importedEvents = validateImportedEvents(events, header.id);

      const { matchupMode: _drop, ...headerRest } = header as unknown as Record<string, unknown>;
      const cleanHeader = { ...headerRest } as unknown as SaveRecord;
      await inTurn(async () => {
        await forgetCarriedAt(db, cleanHeader.id);
        await db.saves.upsert(cleanHeader);
        const existingEvents = await db.events
          .find({ selector: { saveId: cleanHeader.id } })
          .exec();
        await Promise.all(existingEvents.map((event) => event.remove()));
        if (importedEvents.length > 0) {
          await db.events.bulkInsert(importedEvents);
        }
      });
      const cleanId = (cleanHeader as unknown as Record<string, unknown>).id as string;
      nextIdxMap.delete(cleanId);
      appendQueues.delete(cleanId);
      return cleanHeader;
    },

    /**
     * Exports all collections as a v2 signed bundle JSON string.
     * The bundle contains: saves, events, customTeams (teams), seasons,
     * seasonTeams, seasonGames, seasonPlayerState.
     *
     * Signature: fnv1a(RXDB_EXPORT_KEY_V2 + canonicalJSON(header))
     * Per-collection arrays are sorted by `id` before signing (canonicalJSON
     * handles this automatically for object arrays with `id` fields).
     */
    async exportRxdbSaveV2(): Promise<string> {
      const db = await getDbFn();

      const [
        saveDocs,
        eventDocs,
        teamDocs,
        seasonDocs,
        seasonTeamDocs,
        seasonGameDocs,
        seasonPlayerStateDocs,
      ] = await Promise.all([
        db.saves.find().exec(),
        db.events.find().exec(),
        db.teams.find().exec(),
        db.seasons.find().exec(),
        db.seasonTeams.find().exec(),
        db.seasonGames.find().exec(),
        db.seasonPlayerState.find().exec(),
      ]);

      const collections: V2BundleCollections = {
        saves: saveDocs.map((d) => d.toJSON() as unknown as SaveRecord),
        events: eventDocs.map((d) => d.toJSON() as unknown as EventRecord),
        customTeams: teamDocs.map((d) => d.toJSON() as unknown),
        seasons: seasonDocs.map((d) => d.toJSON() as unknown),
        seasonTeams: seasonTeamDocs.map((d) => d.toJSON() as unknown),
        seasonGames: seasonGameDocs.map((d) => d.toJSON() as unknown),
        seasonPlayerState: seasonPlayerStateDocs.map((d) => d.toJSON() as unknown),
        seasonTransactions: [],
        gameHistory: [],
      } as unknown as V2BundleCollections;

      const header: V2BundleHeader = {
        exportedAt: Date.now(),
        appVersion: import.meta.env?.VITE_APP_VERSION ?? "unknown",
        rulesetVersion: await (async () => {
          try {
            const { CURRENT_RULESET_VERSION } = await import("@feat/league/ruleset");
            return CURRENT_RULESET_VERSION as number;
          } catch {
            return 1;
          }
        })(),
        collections,
      };

      const sig = fnv1a(RXDB_EXPORT_KEY_V2 + canonicalJSON(header));
      const payload: RxdbExportedSave = { version: RXDB_EXPORT_VERSION_V2, header, sig };
      return JSON.stringify(payload, null, 2);
    },

    /**
     * Imports a v2 bundle produced by `exportRxdbSaveV2`.
     *
     * Import order: customTeams → seasons → seasonTeams/seasonGames/seasonPlayerState
     *
     * Active-season collision: if an imported season with status='active' already
     * exists locally with the same id, the entire import is rejected.
     *
     * Completed-season id collision: the season id is suffixed with
     * `-imported-<shortToken>` and all child docs' seasonId references are rewritten.
     *
     * @returns The parsed V2BundleHeader on success.
     */
    async importRxdbSaveV2(json: string): Promise<V2BundleHeader> {
      let parsed: unknown;
      try {
        parsed = JSON.parse(json);
      } catch {
        throw new Error("Invalid JSON");
      }
      if (!parsed || typeof parsed !== "object") throw new Error("Invalid save file");
      const bundle = parsed as Record<string, unknown>;

      if (bundle["version"] !== RXDB_EXPORT_VERSION_V2)
        throw new Error("Invalid v2 bundle: wrong version field");

      const rawHeader = bundle["header"] as V2BundleHeader | undefined;
      const sig = bundle["sig"] as string | undefined;
      if (!rawHeader || typeof sig !== "string")
        throw new Error("Invalid save file: missing header or sig");

      const expectedSig = fnv1a(RXDB_EXPORT_KEY_V2 + canonicalJSON(rawHeader));
      if (sig !== expectedSig)
        throw new Error("This save file appears corrupted. Try re-exporting from the source.");

      // Import CURRENT_RULESET_VERSION lazily to avoid circular deps.
      let currentRulesetVersion = 1;
      try {
        // Dynamic import avoids circular dependency at module load time.
        const rulesetModule = await import("@feat/league/ruleset");
        currentRulesetVersion = rulesetModule.CURRENT_RULESET_VERSION;
      } catch {
        // Fall back to 1 if the module is unavailable (e.g., test environment).
        currentRulesetVersion = 1;
      }

      if (rawHeader.rulesetVersion > currentRulesetVersion)
        throw new Error("This save was created with a newer ruleset. Update the app first.");

      const importStartedAt = Date.now();

      // Write import-in-progress tombstone to localStorage.
      try {
        localStorage.setItem(IMPORT_IN_PROGRESS_KEY, "1");
        localStorage.setItem(`${IMPORT_STARTED_AT_KEY_PREFIX}${importStartedAt}`, "1");
      } catch {
        // localStorage unavailable — continue without tombstone.
      }

      try {
        const db = await getDbFn();
        const { collections } = rawHeader;

        // ── 1. seasons — collision check FIRST (before any writes) ─────────
        // No team can play in two seasons at once, so an active season is refused when one of its
        // teams is playing here already.
        const localActiveSeasons = await db.seasons.find({ selector: { status: "active" } }).exec();
        const playing = seasonByPlayingTeam(
          localActiveSeasons.map((d) => d.toJSON() as SeasonRecord),
        );

        const incomingSeasons: Array<Record<string, unknown>> = Array.isArray(collections.seasons)
          ? (collections.seasons as unknown as Array<Record<string, unknown>>)
          : [];
        const idRemap = new Map<string, string>(); // originalId → rewrittenId

        for (const season of incomingSeasons) {
          const seasonId = season["id"] as string;
          const isActive = season["status"] === "active";

          if (isActive) {
            const { leagues } = season as unknown as SeasonRecord;
            const busyIn = leagues
              .flatMap(({ teamIds }) => teamIds)
              .map((id) => playing.get(id))
              .find((local) => local !== undefined);
            if (busyIn) {
              throw new Error(
                `Teams of the season you are importing are playing in "${busyIn.name}". Finish or ` +
                  "abandon that season first.",
              );
            }
          }

          // Any season (active or completed) whose ID already exists locally gets
          // remapped to avoid overwriting local history on repeated imports.
          const existsLocally = !!(await db.seasons.findOne(seasonId).exec());
          if (existsLocally) {
            const shortToken = Math.random().toString(36).slice(2, 8);
            idRemap.set(seasonId, `${seasonId}-imported-${shortToken}`);
          }
        }

        // ── 2. customTeams (teams) — written after collision check ──────────
        if (Array.isArray(collections.customTeams) && collections.customTeams.length > 0) {
          await db.teams.bulkUpsert(
            (collections.customTeams as unknown as TeamRecord[]).map(({ jersey, ...rest }) => {
              // A jersey this version doesn't know can't be drawn.
              const known = parseTeamJersey(jersey);
              const team: TeamRecord = { ...rest, ...(known && { jersey: known }) };
              // Bundles can carry teams stored without `nameLowercase`, which hides them from lists.
              return typeof team.name === "string" ? withNameLowercase(team) : team;
            }),
          );
        }

        // Write seasons with potential id rewrites.
        for (const season of incomingSeasons) {
          const originalId = season["id"] as string;
          const rewrittenId = idRemap.get(originalId) ?? originalId;
          await db.seasons.upsert({
            ...withRemappedLine(season as unknown as SeasonRecord, idRemap),
            id: rewrittenId,
          });
        }

        // Rewrites seasonId AND id fields for all child collections.
        // seasonTeams and seasonGames use a plain id (not composite), but must
        // still be remapped so that re-importing the same bundle twice doesn't
        // silently overwrite the first import's child rows.
        const rewriteChildDoc = (
          doc: Record<string, unknown>,
          idSuffix?: string,
        ): Record<string, unknown> => {
          const sid = doc["seasonId"] as string | undefined;
          if (!sid || !idRemap.has(sid)) return doc;
          const newSeasonId = idRemap.get(sid)!;
          const oldId = doc["id"] as string | undefined;
          // For docs whose id starts with the old seasonId prefix, rewrite it.
          // Otherwise append the remap suffix to keep uniqueness.
          let newId: string | undefined;
          if (oldId?.startsWith(sid + ":")) {
            newId = newSeasonId + oldId.slice(sid.length);
          } else if (oldId) {
            newId = `${oldId}-${idSuffix ?? newSeasonId.slice(-6)}`;
          }
          return { ...doc, id: newId, seasonId: newSeasonId };
        };

        // ── 3. seasonTeams, seasonGames, seasonPlayerState ───────────────────
        const originalTeamDocs = Array.isArray(collections.seasonTeams)
          ? (collections.seasonTeams as unknown as Array<Record<string, unknown>>)
          : [];
        const incomingTeams = originalTeamDocs.map((d) => rewriteChildDoc(d));

        // Build a seasonTeamId remap from original IDs to post-rewrite IDs.
        // This is needed to fix FK references in seasonGames and seasonPlayerState
        // that point to seasonTeam.id values which were also rewritten above.
        const seasonTeamIdRemap = new Map<string, string>();
        originalTeamDocs.forEach((orig, i) => {
          const origId = orig["id"] as string | undefined;
          const newId = incomingTeams[i]?.["id"] as string | undefined;
          if (origId && newId && origId !== newId) {
            seasonTeamIdRemap.set(origId, newId);
          }
        });

        const incomingGames = Array.isArray(collections.seasonGames)
          ? (collections.seasonGames as unknown as Array<Record<string, unknown>>).map((d) => {
              const rewritten = rewriteChildDoc(d);
              const homeId = rewritten["homeSeasonTeamId"] as string | undefined;
              const awayId = rewritten["awaySeasonTeamId"] as string | undefined;
              return {
                ...rewritten,
                homeSeasonTeamId: (homeId && seasonTeamIdRemap.get(homeId)) ?? homeId,
                awaySeasonTeamId: (awayId && seasonTeamIdRemap.get(awayId)) ?? awayId,
              };
            })
          : [];
        const incomingPlayerStates = Array.isArray(collections.seasonPlayerState)
          ? (collections.seasonPlayerState as unknown as Array<Record<string, unknown>>).map(
              (d) => {
                const rewritten = rewriteChildDoc(d);
                const stId = rewritten["seasonTeamId"] as string | undefined;
                return {
                  ...rewritten,
                  seasonTeamId: (stId && seasonTeamIdRemap.get(stId)) ?? stId,
                };
              },
            )
          : [];

        await Promise.all([
          incomingTeams.length > 0
            ? db.seasonTeams.bulkUpsert(
                incomingTeams as unknown as Parameters<typeof db.seasonTeams.bulkUpsert>[0],
              )
            : Promise.resolve(),
          incomingGames.length > 0
            ? db.seasonGames.bulkUpsert(
                incomingGames as unknown as Parameters<typeof db.seasonGames.bulkUpsert>[0],
              )
            : Promise.resolve(),
          incomingPlayerStates.length > 0
            ? db.seasonPlayerState.bulkUpsert(
                incomingPlayerStates as unknown as Parameters<
                  typeof db.seasonPlayerState.bulkUpsert
                >[0],
              )
            : Promise.resolve(),
        ]);

        // ── 4. saves + events ────────────────────────────────────────────────
        if (Array.isArray(collections.saves) && collections.saves.length > 0) {
          const saves = collections.saves as Parameters<typeof db.saves.bulkUpsert>[0];
          await inTurn(() => db.saves.bulkUpsert(saves));
        }
        if (Array.isArray(collections.events) && collections.events.length > 0) {
          await db.events.bulkUpsert(
            collections.events as Parameters<typeof db.events.bulkUpsert>[0],
          );
        }

        // Clear tombstone on success.
        try {
          localStorage.removeItem(IMPORT_IN_PROGRESS_KEY);
          localStorage.removeItem(`${IMPORT_STARTED_AT_KEY_PREFIX}${importStartedAt}`);
        } catch {
          // Non-fatal.
        }

        return rawHeader;
      } catch (err) {
        // Clear tombstone on failure so the interrupted-import check doesn't
        // surface a false positive for a cleanly-rejected import.
        try {
          localStorage.removeItem(IMPORT_IN_PROGRESS_KEY);
          localStorage.removeItem(`${IMPORT_STARTED_AT_KEY_PREFIX}${importStartedAt}`);
        } catch {
          // Non-fatal.
        }
        throw err;
      }
    },

    /**
     * Checks for an interrupted v2 import tombstone in localStorage.
     * If found, removes orphaned `teams` docs that were written during the
     * interrupted import but are not referenced by any season.
     *
     * Call this on app startup after the DB is initialized.
     */
    async checkAndCleanupInterruptedImport(): Promise<void> {
      let inProgress = false;
      let startedAt = 0;
      try {
        inProgress = localStorage.getItem(IMPORT_IN_PROGRESS_KEY) === "1";
        // Find the most recent started-at key.
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key && key.startsWith(IMPORT_STARTED_AT_KEY_PREFIX)) {
            const epoch = parseInt(key.slice(IMPORT_STARTED_AT_KEY_PREFIX.length), 10);
            if (!isNaN(epoch) && epoch > startedAt) startedAt = epoch;
          }
        }
      } catch {
        return; // localStorage unavailable.
      }

      if (!inProgress) return;

      // Remove orphaned teams: written after (startedAt - 5000) ms and not
      // referenced by any season's leagues[].teamIds.
      const db = await getDbFn();
      const allSeasons = await db.seasons.find().exec();
      const referencedTeamIds = new Set<string>();
      for (const season of allSeasons) {
        const leagues = (season.toJSON() as unknown as { leagues?: Array<{ teamIds?: string[] }> })
          .leagues;
        if (Array.isArray(leagues)) {
          for (const league of leagues) {
            if (Array.isArray(league.teamIds)) {
              for (const tid of league.teamIds) referencedTeamIds.add(tid);
            }
          }
        }
      }

      if (startedAt > 0) {
        // Remove orphaned teams: created at or after the import started and not
        // referenced by any season's leagues[].teamIds.
        // Using `startedAt` (not `startedAt - 5000`) to avoid incorrectly
        // deleting teams the user created just before triggering the import.
        const allTeams = await db.teams.find().exec();
        const orphans = allTeams.filter((t) => {
          const doc = t.toJSON() as unknown as { createdAt?: string | number; id: string };
          const created =
            typeof doc.createdAt === "number"
              ? doc.createdAt
              : doc.createdAt
                ? new Date(doc.createdAt).getTime()
                : 0;
          return created >= startedAt && !referencedTeamIds.has(doc.id);
        });
        await Promise.all(orphans.map((t) => t.remove()));
      }

      // Clear tombstone.
      try {
        localStorage.removeItem(IMPORT_IN_PROGRESS_KEY);
        for (let i = localStorage.length - 1; i >= 0; i--) {
          const key = localStorage.key(i);
          if (key && key.startsWith(IMPORT_STARTED_AT_KEY_PREFIX)) {
            localStorage.removeItem(key);
          }
        }
      } catch {
        // Non-fatal.
      }
    },
  };
}

/** Default SaveStore backed by the IndexedDB singleton. */
export const SaveStore = buildStore(getDb);

/**
 * Factory for creating a SaveStore with a custom db getter — useful for tests
 * where a fresh in-memory database should be injected.
 */
export const makeSaveStore = (getDbFn: GetDb) => buildStore(getDbFn);
