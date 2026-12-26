/**
 * Records the browser database of the real app, for src/test/safetyNet/describeOldDatabase.ts.
 *
 * Plays the built app in Chromium: imports teams, picks a mascot, finishes one game,
 * leaves a second one unfinished with a save, and plays a league into its fifth game day. Then it
 * copies every IndexedDB store, row for row.
 *
 * Record a new file just before a change to what is saved (a schema version, a new collection).
 * Never record over an old one: each file stands for players who last opened the app back then.
 *
 *   yarn build
 *   RECORD_DATABASE=2026-12-23 npx playwright test --project=record-database --trace off
 *   yarn vitest run src/test/safetyNet
 *
 * The second recording of a day gets a word after its date, such as 2026-12-22-before-numbers.
 *
 * It writes the recording and a test file for it. The first run of that test fails on purpose, after
 * writing what the app shows for the recording; check that file, then commit all three.
 */
import { expect, type Page, test } from "@playwright/test";
import { existsSync, writeFileSync } from "fs";
import path from "path";

import {
  createMixedManagedSeason,
  openSavesModal,
  pauseGame,
  saveCurrentGame,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

const LEAGUE_GAMES = 4;
/** Progress is written after the row of a save appears. */
const SETTLE_MS = 1_000;

/** Copies every IndexedDB database of the page: its stores, their indexes and all rows. */
async function dumpDatabases(page: Page): Promise<unknown[]> {
  return page.evaluate(async () => {
    const done = <T>(request: IDBRequest<T>): Promise<T> =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

    const infos = await indexedDB.databases();
    return Promise.all(
      infos.map(async ({ name, version }) => {
        const db = await done(indexedDB.open(name!));
        const stores = await Promise.all(
          [...db.objectStoreNames].map(async (storeName) => {
            const store = db.transaction(storeName).objectStore(storeName);
            const indexes = [...store.indexNames].map((indexName) => {
              const { keyPath, unique, multiEntry } = store.index(indexName);
              return { name: indexName, keyPath, unique, multiEntry };
            });
            const { keyPath, autoIncrement } = store;
            return {
              name: storeName,
              keyPath,
              autoIncrement,
              indexes,
              rows: await done(store.getAll()),
            };
          }),
        );
        db.close();
        return { name: name!, version: version!, stores };
      }),
    );
  });
}

async function saveAndSettle(page: Page): Promise<void> {
  await saveCurrentGame(page);
  await page.waitForTimeout(SETTLE_MS);
}

test("record the app's database", async ({ page }) => {
  test.setTimeout(10 * 60 * 1000);
  const name = process.env.RECORD_DATABASE!;
  expect(name, "RECORD_DATABASE must start with a date").toMatch(
    /^\d{4}-\d{2}-\d{2}[a-z]?(-[a-z]+)*$/,
  );
  const safetyNet = path.resolve(__dirname, "../../src/test/safetyNet");
  const output = path.join(safetyNet, "databases", `${name}.json`);
  expect(existsSync(output), `${output} exists; old recordings are never replaced`).toBe(false);

  await page.addInitScript(() => {
    localStorage.setItem("speed", localStorage.getItem("speed") ?? "0"); // Instant
    localStorage.setItem("_e2eNoInningPause", "1");
  });

  // A finished game, with its batting and pitching lines.
  await startGameViaPlayBall(page, { seed: "safety-net-finished" });
  await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 90_000 });
  await openSavesModal(page);

  // An unfinished game with a save. Not instant, so it's still going when it's saved.
  await page.evaluate(() => localStorage.setItem("speed", "150"));
  await startGameViaPlayBall(page, { seed: "safety-net-unfinished" });
  await waitForLogLines(page, 40);
  await pauseGame(page);
  await expect(page.getByTestId("game-over-banner")).not.toBeVisible();
  await saveAndSettle(page);

  // A mascot picked by hand, on a team with plain caps and sleeves and a jersey of its own.
  await page.goto("/teams");
  await page.getByTestId("custom-team-edit-button").first().click();
  await page.getByTestId("team-step-look").click();
  await page.getByTestId("look-tab-mascot").click();
  await page.getByTestId("mascot-picker-toggle").click();
  await page.getByRole("radio", { name: "Fox", exact: true }).check();
  await page.getByTestId("logo-on-uniforms").uncheck();
  await page.getByTestId("look-tab-jersey").click();
  await page.getByTestId("ct-jersey-front").getByRole("radio", { name: "Big mascot" }).check();
  await page.getByTestId("custom-team-save-button").click();
  await expect(page.getByTestId("custom-team-list")).toBeVisible();

  // A league with one of the player's own teams, a few of its games in.
  await createMixedManagedSeason(page);
  const advanceSeason = page.getByTestId("simulate-day-button");
  const autoSimulate = page.getByTestId("auto-sim-next-game-button");
  await advanceSeason.click();
  for (let game = 0; game < LEAGUE_GAMES; game++) {
    await autoSimulate.click({ timeout: 30_000 });
    await expect(autoSimulate).toHaveAttribute("aria-busy", "false", { timeout: 30_000 });
  }

  // The next league game has begun and has a save of its own.
  await page.getByTestId("watch-next-game-button").click();
  await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
  await waitForLogLines(page, 10);
  await pauseGame(page);
  // A league game has no save button: it keeps itself.
  await page.waitForTimeout(SETTLE_MS);

  const databases = await dumpDatabases(page);
  writeFileSync(output, `${JSON.stringify({ databases })}\n`);
  writeFileSync(
    path.join(safetyNet, `oldDatabase.${name}.test.ts`),
    `import { describeOldDatabase } from "./describeOldDatabase";\n\ndescribeOldDatabase("${name}");\n`,
  );
});
