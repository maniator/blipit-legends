/**
 * A database saved by an older version of the app must open and read the same after any change.
 *
 * Each file in databases/ is every IndexedDB store of the real app, copied from Chromium by
 * e2e/tests/record-database.spec.ts on the day in its name. Add recordings, never replace them. Each
 * has a test file of its own.
 *
 * What the app showed for it that day is in the .shown.json file beside it.
 *
 * New fields are fine. Any other failure means that a player with that database loses something, so
 * fix the code. If a change renames or replaces a field on purpose, translate the recorded rows here,
 * in the same pull request, and leave the recordings alone.
 */
import type { PlayerLook } from "@blipit/league";
import {
  finalGameNumber,
  hasPlayoffs,
  isShirtNumber,
  parseLook,
  PLAYER_FACES,
} from "@blipit/league";
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { EngineGameStore } from "@feat/engineGames/storage/engineGameStore";
import { LeagueStore } from "@feat/league/storage/leagueStore";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { existsSync, readFileSync, writeFileSync } from "fs";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { _resetDbSingletonForTests, type DbCollections, getDb } from "@storage/db";
import { BallgameDexieDb } from "@storage/dexieDb";
import { copyRxCollectionsForTesting } from "@storage/isolatedRxCopy";

vi.mock("@feat/gameplay/sim/headless", async (importActual) => ({
  ...(await importActual<typeof import("@feat/gameplay/sim/headless")>()),
  runHeadlessGameSim: (await import("./madeUpGame")).playMadeUpGame,
}));

type Row = Record<string, unknown> & { id: string };

interface RecordedStore {
  name: string;
  keyPath: string;
  autoIncrement: boolean;
  indexes: {
    name: string;
    keyPath: string | string[];
    unique: boolean;
    multiEntry: boolean;
  }[];
  rows: Row[];
}

interface RecordedDatabase {
  name: string;
  version: number;
  stores: RecordedStore[];
}

interface Recording {
  /** The marker that older versions kept beside the database. */
  epoch?: string;
  databases: RecordedDatabase[];
}

const RECORDINGS = path.join(__dirname, "databases");
const TIMEOUT_MS = 60_000;
/** Every game left in the season is played pitch by pitch, over a minute on a slow GitHub machine. */
const SEASON_TIMEOUT_MS = 240_000;

/** Older recordings predate the new engine. */
const MAY_BE_EMPTY = ["engineGames", "engineEvents"];

/** Deleted rows stay in the store, marked "1". */
const STILL_THERE = "0";

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function restore({ name, version, stores }: RecordedDatabase): Promise<void> {
  const opening = indexedDB.open(name, version);
  opening.onupgradeneeded = () => {
    for (const { name: storeName, keyPath, autoIncrement, indexes, rows } of stores) {
      const store = opening.result.createObjectStore(storeName, { keyPath, autoIncrement });
      for (const index of indexes) store.createIndex(index.name, index.keyPath, index);
      for (const row of rows) store.put(row);
    }
  };
  (await done(opening)).close();
}

/** What the app saved in a collection, without the fields the database library keeps for itself. */
function recordedRows(recording: Recording): Map<keyof DbCollections, Row[]> {
  const collections = new Map<keyof DbCollections, Row[]>();
  for (const { name, stores } of recording.databases) {
    const collection = name.split("--").at(-1)!;
    if (collection.startsWith("_")) continue;
    const rows = stores.find((store) => store.name === "docs")!.rows;
    collections.set(
      collection as keyof DbCollections,
      rows
        .filter((row) => row._deleted === STILL_THERE)
        .map(({ _meta, _rev, _deleted, _attachments, ...row }) => row as Row),
    );
  }
  return collections;
}

const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : 1);

/**
 * Compares with a recording, allowing new fields. The first run of a new recording writes the file
 * and fails, so that nobody records by accident and the file gets read before it's committed.
 */
function expectRecorded(file: string, value: unknown): void {
  if (!existsSync(file)) {
    writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
    throw new Error(`Wrote ${file}. Check that it is right, then run the test again.`);
  }
  const plain: unknown = JSON.parse(JSON.stringify(value));
  expect(plain).toMatchObject(JSON.parse(readFileSync(file, "utf8")) as object);
}

/**
 * Call it from one test file per recording: the database library can't open a database again after
 * closing it in the same process, so the tests below share one, and each file gets its own process.
 */
type OldLook = Omit<Partial<PlayerLook>, "height" | "beard"> & { height: number; beard: number[] };

export function describeOldDatabase(name: string, options: { newEngine?: boolean } = {}): void {
  describe(`the database recorded on ${name}`, () => {
    const file = path.join(RECORDINGS, `${name}.json`);
    const recording = JSON.parse(readFileSync(file, "utf8")) as Recording;

    beforeAll(async () => {
      if (recording.epoch) localStorage.setItem("ballgame:schemaEpoch", recording.epoch);
      await Promise.all(recording.databases.map(restore));
    });

    afterAll(_resetDbSingletonForTests);

    it(
      "opens with no saved field lost or changed",
      async () => {
        const db = await getDb();
        for (const [collection, recorded] of recordedRows(recording)) {
          // New-engine saves and their events live in engineGames and engineEvents instead.
          const legacyOnly =
            options.newEngine && (collection === "events" || collection === "saves");
          if (!MAY_BE_EMPTY.includes(collection) && !legacyOnly)
            expect(recorded.length, `${collection} was recorded empty`).toBeGreaterThan(0);
          const docs = await db[collection].find().exec();
          const rows = docs.map((doc) => doc.toJSON() as unknown as Row);
          expect(rows.length, collection).toBe(recorded.length);
          // A newer version may add fields to a row, but not drop or change one.
          expect(rows.sort(byId), collection).toMatchObject(recorded.sort(byId));
        }
      },
      TIMEOUT_MS,
    );

    if (options.newEngine)
      it(
        "opens a recorded live engine game with its recorded half innings",
        async () => {
          const recorded = recordedRows(recording);
          const halves = recorded.get("engineEvents") ?? [];
          const game = (recorded.get("engineGames") ?? []).find(
            (row) => row.status === "live" && halves.some((half) => half.gameId === row.id),
          );
          expect(game, "a live game with recorded events").toBeDefined();
          const expected = halves.filter((half) => half.gameId === game!.id).sort(byId);
          expect(expected.length).toBeGreaterThan(0);
          expect(
            expected.every((half) => Array.isArray(half.events) && half.events.length > 0),
          ).toBe(true);

          const opened = await EngineGameStore.open(game!.id);
          expect(opened.ok).toBe(true);
          const actual = await EngineGameStore.readHalves(game!.id);
          expect(actual.sort(byId)).toMatchObject(expected);
        },
        TIMEOUT_MS,
      );

    if (options.newEngine)
      it(
        "copies every recorded collection into the isolated destination",
        async () => {
          const source = await getDb();
          const destination = new BallgameDexieDb(`isolated-copy-${name}`);
          try {
            await destination.open();
            await copyRxCollectionsForTesting(source, destination, { sourceQuiesced: true });
            for (const [collection] of recordedRows(recording)) {
              const documents = await source[collection].find().exec();
              const expected = documents.map((document) => document.toJSON() as unknown as Row);
              const actual = (await destination.table(collection).toArray()) as Row[];
              expect(actual.sort(byId), collection).toEqual(expected.sort(byId));
            }
          } finally {
            await destination.delete();
          }
        },
        TIMEOUT_MS,
      );

    it(
      "shows the same teams, saves, standings and career stats",
      async () => {
        const teams = await CustomTeamStore.listCustomTeams();
        const saves = await SaveStore.listSaves();
        const season = (await LeagueStore.getActiveSeason())!;
        const seasonTeams = await LeagueStore.getSeasonTeams(season.id);
        const seasonGames = await LeagueStore.getSeasonGames(season.id, "completed");
        const teamsWithGames = recordedRows(recording)
          .get("completedGames")!
          .flatMap((game) => [game.homeTeamId as string, game.awayTeamId as string]);

        const playerWithStats = (collection: "batterGameStats" | "pitcherGameStats") =>
          recordedRows(recording).get(collection)![0].playerId as string;

        const shown = {
          teams: teams.map(({ id, name, roster }) => ({
            id,
            name,
            lineup: roster.lineup.map((player) => player.name),
            bench: roster.bench?.map((player) => player.name),
            pitchers: roster.pitchers.map((player) => player.name),
          })),
          saves: saves.map(({ name, progressIdx, inningSnapshot, scoreSnapshot }) => ({
            name,
            progressIdx,
            inningSnapshot,
            scoreSnapshot,
          })),
          season: { name: season.name, day: season.currentGameDay, seed: season.masterSeed },
          standings: deriveStandings(
            seasonGames,
            seasonTeams.map((team) => team.id),
            season.rulesetVersion,
          ),
          careers: await Promise.all(
            [...new Set(teamsWithGames)].sort().map(async (id) => ({
              id,
              summary: await GameHistoryStore.getTeamCareerSummary(id),
              batting: await GameHistoryStore.getTeamCareerBattingStats(id),
              pitching: await GameHistoryStore.getTeamCareerPitchingStats(id),
              battingLeaders: await GameHistoryStore.getTeamBattingLeaders(id, { minAbForAvg: 1 }),
              pitchingLeaders: await GameHistoryStore.getTeamPitchingLeaders(id, {
                minOutsForEra: 1,
              }),
            })),
          ),
          batter: await GameHistoryStore.getPlayerCareerBatting(playerWithStats("batterGameStats")),
          pitcher: await GameHistoryStore.getPlayerCareerPitching(
            playerWithStats("pitcherGameStats"),
          ),
        };

        expectRecorded(path.join(RECORDINGS, `${name}.shown.json`), shown);
      },
      TIMEOUT_MS,
    );

    it("has a shirt number saved for every player, different within each team", async () => {
      const players = await (await getDb()).players.find().exec();
      const shirts = players.map(({ teamId, jerseyNumber }) => `${teamId} ${jerseyNumber}`);
      expect(players.every(({ jerseyNumber }) => isShirtNumber(jerseyNumber))).toBe(true);
      expect(new Set(shirts).size).toBe(players.length);
    });

    it("has a look saved for every player, with a face that no teammate has", async () => {
      const players = await (await getDb()).players.find().exec();
      expect(players.every(({ look }) => parseLook(look))).toBe(true);
      const faces = players.map(({ teamId, look }) => `${teamId} ${look!.face}`);
      // Only relievers may share one, on a team with more players than there are faces.
      const teams = new Set(players.map(({ teamId }) => teamId));
      const crowded = [...teams].reduce((over, id) => {
        const size = players.filter(({ teamId }) => teamId === id).length;
        return over + Math.max(0, size - PLAYER_FACES.length);
      }, 0);
      expect(new Set(faces).size).toBe(players.length - crowded);
    });

    const looks = path.join(RECORDINGS, `${name}.looks.json`);
    it.runIf(existsSync(looks))("keeps the looks that 3D gave before they were saved", async () => {
      // Worked out by the game as it was before looks were saved (f9696975). Saving rounds to 0.01.
      const before = JSON.parse(readFileSync(looks, "utf8")) as Record<string, OldLook>;
      const players = await (await getDb()).players.find().exec();
      expect(players).toHaveLength(Object.keys(before).length);
      for (const { id, look } of players) {
        const { height, beard, ...rest } = before[id];
        expect(look).toMatchObject(rest);
        expect(look!.height).toBeCloseTo(height, 1);
        const { goatee, full, scruff } = look!.beard;
        [goatee, full, scruff].forEach((is, i) => expect(is).toBeCloseTo(beard[i], 1));
      }
    });

    // Last, because it changes the database.
    it(
      "can finish its league",
      async () => {
        const { id } = (await LeagueStore.getActiveSeason())!;
        const planned = await LeagueStore.getSeasonGames(id);
        await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });

        const season = await (await getDb()).seasons.findOne(id).exec();
        const finished = await LeagueStore.getSeasonGames(id, "completed");
        const teams = await LeagueStore.getSeasonTeams(id);
        const finals = finished.filter((game) => finalGameNumber(game) !== null);
        const decider = finals.sort((a, b) => a.gameDay - b.gameDay).at(-1);
        // The winner of the final's last game, or first place in seasons without a final.
        const [champion] = deriveStandings(
          decider ? [{ ...decider, id: "decider" }] : finished,
          teams.map((team) => team.id),
          season!.rulesetVersion,
        );
        expect(finals.length > 0, "a final only where one is planned").toBe(hasPlayoffs(season!));
        expect(finished.length - finals.length).toBeGreaterThanOrEqual(planned.length);
        expect(season?.status).toBe("complete");
        expect(season?.championTeamId).toBe(champion.seasonTeamId);
        expect(finished).toHaveLength((await LeagueStore.getSeasonGames(id)).length);
      },
      SEASON_TIMEOUT_MS,
    );
  });
}
