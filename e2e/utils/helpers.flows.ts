import { expect, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import {
  batterGameStatsV1CollectionConfig,
  completedGamesV1CollectionConfig,
  pitcherGameStatsV1CollectionConfig,
} from "../../src/features/careerStats/storage/schemaV1";
import {
  playersV1CollectionConfig,
  teamsV1CollectionConfig,
} from "../../src/features/customTeams/storage/schemaV1";
import {
  eventsV1CollectionConfig,
  savesV1CollectionConfig,
} from "../../src/features/saves/storage/schemaV1";
import {
  configureNewGame,
  DEFAULT_E2E_SEED,
  dispatchClickUntil,
  ensureDemoSeedSuppressed,
  ensureMutedAnnouncementsInit,
  type GameConfig,
  resetAppState,
} from "./helpers.core";
import { expectNoRawIdsVisible } from "./helpers.gameplay";

/**
 * Ensures at least two deterministic custom teams exist for tests that need to
 * start a custom exhibition game.
 */
export async function createDefaultCustomTeamsForTest(page: Page): Promise<void> {
  await importTeamsFixture(page, "fixture-teams.json");
}

/**
 * Starts the game by importing default fixture teams, configuring setup, and
 * clicking Play Ball.
 */
export async function startGameViaPlayBall(page: Page, options: GameConfig = {}): Promise<void> {
  await resetAppState(page);
  await importTeamsFixture(page, options.teamsFixture ?? "fixture-teams.json", { minTeams: 2 });
  await page.getByTestId("home-new-game-button").click();
  await expect(page.getByTestId("exhibition-setup-page")).toBeVisible({ timeout: 10_000 });

  const awaySelect = page.getByTestId("new-game-custom-away-team-select");
  await expect(awaySelect).toBeVisible({ timeout: 30_000 });

  await configureNewGame(page, {
    seed: options.seed ?? DEFAULT_E2E_SEED,
    ...(options.managedTeam !== undefined ? { managedTeam: options.managedTeam } : {}),
    ...(options.teams && { teams: options.teams }),
  });

  await expect(page.getByTestId("new-game-custom-away-team-select")).not.toHaveValue("", {
    timeout: 20_000,
  });
  await expect(page.getByTestId("new-game-custom-home-team-select")).not.toHaveValue("", {
    timeout: 5_000,
  });

  const playBallButton = page.getByTestId("play-ball-button");
  const setupSurface = page
    .getByTestId("exhibition-setup-page")
    .or(page.getByTestId("new-game-dialog"));

  await dispatchClickUntil(
    playBallButton,
    async () => {
      await expect(setupSurface).not.toBeVisible({ timeout: 2_000 });
    },
    {
      guard: async () => await setupSurface.isVisible(),
      timeout: 30_000,
    },
  );

  await expect(setupSurface).not.toBeVisible({ timeout: 25_000 });
  // Classic shows the scoreboard; 3D Broadcast replaces it with its own stage.
  await expect(page.getByTestId("scoreboard").or(page.getByTestId("broadcast-stage"))).toBeVisible({
    timeout: 15_000,
  });
  if (!options.withoutNewEngine)
    await expect(
      page.locator('[data-engine="new"]'),
      "the new engine plays every new game",
    ).toHaveCount(1);
  await expectNoRawIdsVisible(page);
}

/**
 * Loads a pre-crafted save fixture directly from the Home screen.
 */
export async function loadFixture(
  page: Page,
  fixtureName: string,
  teamsFixtureName = "fixture-teams.json",
): Promise<void> {
  await ensureMutedAnnouncementsInit(page);
  await ensureDemoSeedSuppressed(page);
  await importTeamsFixture(page, teamsFixtureName);

  await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
  const saveName = await seedSaveFixture(page, fixtureName);
  await loadLocalSaveByName(page, saveName);
  await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
  await expectNoRawIdsVisible(page);
}

export interface SaveFixtureData {
  header: Record<string, unknown>;
  events: Record<string, unknown>[];
}

let savesSeeded = 0;

/**
 * Places a save fixture in the browser's local RxDB collections for E2E setup, and returns the
 * name it is listed under. The test then loads it through the normal local Saves UI; this
 * deliberately avoids exercising a removed user-facing JSON import flow.
 */
export async function seedSaveFixture(
  page: Page,
  fixtureName: string,
  modify?: (fixture: SaveFixtureData) => void,
): Promise<string> {
  const fixturePath = path.resolve(__dirname, "../fixtures", fixtureName);
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as SaveFixtureData;
  modify?.(fixture);
  return seedSaveData(page, fixture);
}

/**
 * Seeds an edited in-memory save fixture into local IndexedDB for a test, and returns the name it
 * is listed under. Every call makes a save of its own, with a name that no other save has: the
 * game on screen has a save too, often of the same teams, and a test can seed one file twice.
 */
export async function seedSaveData(
  page: Page,
  { header, events }: SaveFixtureData,
): Promise<string> {
  const mark = `fixture ${++savesSeeded}`;
  const id = `${String(header["id"])}_${savesSeeded}`;
  const name = `${String(header["name"])} (${mark})`;
  await seedRxdbDocuments(page, "saves", [{ ...header, id, name }]);
  await seedRxdbDocuments(
    page,
    "events",
    events.map((event) => ({ ...event, id: `${id}:${String(event["idx"])}`, saveId: id })),
  );
  return name;
}

/** Opens a locally persisted save through the normal Saves page and Load button. */
export async function loadLocalSaveByName(page: Page, saveName: string): Promise<void> {
  await page.goto("/");
  await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
  const saves = page.getByTestId("saves-page");
  // A busy phone can miss the first tap, so keep trying until the list is there.
  await expect(async () => {
    if (!(await saves.isVisible())) {
      await page.getByTestId("home-load-saves-button").click({ timeout: 2_000 });
    }
    await expect(saves).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });
  const saveRow = page.getByTestId("saves-list-item").filter({ hasText: saveName });
  await expect(saveRow).toBeVisible({ timeout: 15_000 });
  await saveRow.getByTestId("load-save-button").click();
  await expect(page.getByTestId("scoreboard").or(page.getByTestId("broadcast-stage"))).toBeVisible({
    timeout: 15_000,
  });
}

const collectionVersions = {
  saves: savesV1CollectionConfig.schema.version,
  events: eventsV1CollectionConfig.schema.version,
  teams: teamsV1CollectionConfig.schema.version,
  players: playersV1CollectionConfig.schema.version,
  completedGames: completedGamesV1CollectionConfig.schema.version,
  batterGameStats: batterGameStatsV1CollectionConfig.schema.version,
  pitcherGameStats: pitcherGameStatsV1CollectionConfig.schema.version,
};

/**
 * Writes fixture records into the app's local RxDB IndexedDB collection.
 * The app must have initialized the database first; callers should navigate or
 * reload before asserting on the records so RxDB reads the persisted documents.
 */
export async function seedRxdbDocuments(
  page: Page,
  collection: keyof typeof collectionVersions,
  documents: Record<string, unknown>[],
): Promise<void> {
  await page.evaluate(
    async ({ collectionName, version, rows }) => {
      const name = `rxdb-dexie-ballgame--${version}--${collectionName}`;
      const deadline = Date.now() + 30_000;
      let db: IDBDatabase | null = null;

      // Opening a missing IndexedDB name without a version creates an empty database.
      // Abort that upgrade and retry instead of leaving a database without RxDB's "docs" store.
      while (!db && Date.now() < deadline) {
        db = await new Promise<IDBDatabase | null>((resolve, reject) => {
          const request = indexedDB.open(name);
          let missing = false;
          request.onupgradeneeded = () => {
            missing = true;
            request.transaction?.abort();
          };
          request.onsuccess = () => {
            const opened = request.result;
            if (!opened.objectStoreNames.contains("docs")) {
              opened.close();
              reject(new Error(`RxDB fixture database ${name} has no "docs" object store`));
              return;
            }
            resolve(opened);
          };
          request.onerror = () => {
            if (missing) resolve(null);
            else reject(request.error ?? new Error(`Could not open RxDB fixture database ${name}`));
          };
        });
        if (!db) await new Promise((resolve) => setTimeout(resolve, 50));
      }

      if (!db) {
        throw new Error(`RxDB fixture database ${name} was not initialized before seeding`);
      }

      const openedDb = db;
      try {
        await new Promise<void>((resolve, reject) => {
          const transaction = openedDb.transaction("docs", "readwrite");
          const store = transaction.objectStore("docs");
          rows.forEach((document, index) => {
            store.put({
              ...document,
              // RxDB storage-dexie encodes indexed booleans as "0"/"1";
              // `_deleted` is always indexed and decoded back to boolean on reads.
              _deleted: "0",
              _rev: `1-e2e-fixture-${index}`,
              _meta: { lwt: Date.now() + index },
              _attachments: {},
            });
          });
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error);
          transaction.onabort = () => reject(transaction.error);
        });
      } finally {
        openedDb.close();
      }
    },
    { collectionName: collection, version: collectionVersions[collection], rows: documents },
  );
}

export interface ImportTeamsFixtureOptions {
  minTeams?: number;
  returnHome?: boolean;
}

/**
 * Seeds custom-team fixture records into local IndexedDB for E2E setup.
 * Production flows must use the team editor; the fixture setup bypasses the
 * removed user-facing JSON transfer interface.
 */
export async function importTeamsFixture(
  page: Page,
  fixtureName: string,
  options: ImportTeamsFixtureOptions = {},
): Promise<void> {
  const minTeams = options.minTeams ?? 1;
  const returnHome = options.returnHome ?? true;
  const fixturePath = path.resolve(__dirname, "../fixtures", fixtureName);
  const fixture = JSON.parse(readFileSync(fixturePath, "utf8")) as {
    payload: {
      teams: Array<{
        id: string;
        schemaVersion?: number;
        createdAt?: string;
        updatedAt?: string;
        name: string;
        abbreviation?: string;
        nickname?: string;
        city?: string;
        slug?: string;
        colors?: Record<string, unknown>;
        logo?: Record<string, unknown>;
        jersey?: Record<string, unknown>;
        metadata?: Record<string, unknown>;
        statsProfile?: string;
        fingerprint?: string;
        roster: {
          lineup: Array<Record<string, unknown>>;
          bench?: Array<Record<string, unknown>>;
          pitchers: Array<Record<string, unknown>>;
        };
      }>;
    };
  };

  await ensureMutedAnnouncementsInit(page);
  await ensureDemoSeedSuppressed(page);
  await page.goto("/");
  await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });

  const teams = fixture.payload.teams.map((team) => {
    const now = new Date().toISOString();
    const teamDoc = {
      id: team.id,
      schemaVersion: team.schemaVersion ?? 1,
      createdAt: team.createdAt ?? now,
      updatedAt: team.updatedAt ?? now,
      name: team.name,
      nameLowercase: team.name.toLowerCase(),
      ...(team.abbreviation !== undefined && { abbreviation: team.abbreviation }),
      ...(team.nickname !== undefined && { nickname: team.nickname }),
      ...(team.city !== undefined && { city: team.city }),
      ...(team.slug !== undefined && { slug: team.slug }),
      ...(team.colors !== undefined && { colors: team.colors }),
      ...(team.logo !== undefined && { logo: team.logo }),
      ...(team.jersey !== undefined && { jersey: team.jersey }),
      metadata: team.metadata ?? { archived: false },
      ...(team.statsProfile !== undefined && { statsProfile: team.statsProfile }),
      ...(team.fingerprint !== undefined && { fingerprint: team.fingerprint }),
    };
    const playerDocs = (
      [
        ["lineup", team.roster.lineup],
        ["bench", team.roster.bench ?? []],
        ["pitchers", team.roster.pitchers],
      ] as const
    ).flatMap(([section, players]) =>
      players.map((player, orderIndex) => {
        const { sig: _sig, ...fields } = player;
        return {
          ...fields,
          teamId: team.id,
          section,
          orderIndex,
          createdAt: team.createdAt ?? now,
          updatedAt: team.updatedAt ?? now,
          schemaVersion: 1,
        };
      }),
    );
    return { team: teamDoc, players: playerDocs };
  });

  await seedRxdbDocuments(
    page,
    "teams",
    teams.map(({ team }) => team),
  );
  await seedRxdbDocuments(
    page,
    "players",
    teams.flatMap(({ players }) => players),
  );

  await page.goto(returnHome ? "/" : "/teams");
  if (returnHome) {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
  } else {
    await expect(page.getByTestId("manage-teams-screen")).toBeVisible({ timeout: 15_000 });
  }
  await expect(async () => {
    const count = await page.evaluate(async (version) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(`rxdb-dexie-ballgame--${version}--teams`);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const count = await new Promise<number>((resolve, reject) => {
        const request = db.transaction("docs").objectStore("docs").count();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      return count;
    }, collectionVersions.teams);
    expect(count).toBeGreaterThanOrEqual(minTeams);
  }).toPass({ timeout: 15_000, intervals: [250, 500, 1000] });
}
