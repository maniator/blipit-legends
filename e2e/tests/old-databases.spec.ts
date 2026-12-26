/**
 * Games that a player saved in an earlier version open and go on after an update, in real browsers.
 *
 * The databases are the recordings that record-database.spec.ts made of the versions of those days.
 * src/test/safetyNet reads every row of them; this plays on from the saves.
 */
import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

const RECORDINGS = path.resolve(__dirname, "../../src/test/safetyNet/databases");

interface Shown {
  saves: {
    name: string;
    progressIdx: number;
    scoreSnapshot: { away: number; home: number };
  }[];
}

const read = <T>(file: string): T =>
  JSON.parse(readFileSync(path.join(RECORDINGS, file), "utf8")) as T;

/** Puts a recorded database in the browser, before the app has opened one of its own. */
async function restoreDatabase(page: Page, name: string): Promise<void> {
  const { databases } = read<{ databases: unknown[] }>(`${name}.json`);
  await page.route("**/no-app-here", (route) =>
    route.fulfill({ contentType: "text/html", body: "<p>Empty</p>" }),
  );
  await page.goto("/no-app-here");
  await page.evaluate(async (recorded) => {
    interface Store {
      name: string;
      keyPath: string;
      autoIncrement: boolean;
      indexes: { name: string; keyPath: string | string[]; unique: boolean; multiEntry: boolean }[];
      rows: unknown[];
    }
    for (const { name: dbName, version, stores } of recorded as {
      name: string;
      version: number;
      stores: Store[];
    }[])
      await new Promise<void>((resolve, reject) => {
        const opening = indexedDB.open(dbName, version);
        opening.onupgradeneeded = () => {
          for (const { name: storeName, keyPath, autoIncrement, indexes, rows } of stores) {
            const store = opening.result.createObjectStore(storeName, { keyPath, autoIncrement });
            for (const index of indexes) store.createIndex(index.name, index.keyPath, index);
            for (const row of rows) store.put(row);
          }
        };
        opening.onsuccess = () => {
          opening.result.close();
          resolve();
        };
        opening.onerror = () => reject(opening.error);
      });
  }, databases);
}

/** Where the game on screen stands, as the page keeps it when it goes away. */
const gameNow = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const left = JSON.parse(sessionStorage.getItem("gameLeft") ?? "null");
    const state = left?.stateSnapshot.state;
    return { pitch: Number(state?.pitchKey ?? -1), score: state?.score as [number, number] };
  });

for (const { name, title } of [
  { name: "2026-12-22d", title: "from before the new engine" },
  { name: "2026-12-24-release", title: "from version 1.4.0" },
])
  test(`games ${title} are listed, open where they stopped, and go on`, async ({ page }) => {
    const { saves } = read<Shown>(`${name}.shown.json`);
    await restoreDatabase(page, name);
    await page.goto("/saves");

    const listed = page.getByTestId("saves-list-item");
    await expect(listed).toHaveCount(saves.length, { timeout: 30_000 });
    for (const save of saves)
      await expect(listed.filter({ hasText: save.name }).first()).toBeVisible();

    const unfinished = saves.find((save) => /Inning \d+$/.test(save.name))!;
    // Slow, so that the first look at the game comes before many more pitches.
    await page.evaluate(() => localStorage.setItem("speed", "1200"));
    await listed.filter({ hasText: unfinished.name }).getByTestId("load-save-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 30_000 });
    await expect
      .poll(async () => (await gameNow(page)).pitch, { timeout: 30_000 })
      .toBeGreaterThan(0);

    const opened = await gameNow(page);
    expect(opened.pitch).toBeGreaterThanOrEqual(unfinished.progressIdx - 2);
    expect(opened.pitch).toBeLessThan(unfinished.progressIdx + 15);
    expect(opened.score[0]).toBeGreaterThanOrEqual(unfinished.scoreSnapshot.away);
    expect(opened.score[1]).toBeGreaterThanOrEqual(unfinished.scoreSnapshot.home);
    await expect
      .poll(async () => (await gameNow(page)).pitch, { timeout: 60_000 })
      .toBeGreaterThan(opened.pitch + 2);
  });
