import { expect, type Page, test } from "@playwright/test";

import { importTeamsFixture, resetAppState } from "../utils/helpers";

/**
 * Turns the teams on this device back into teams of the previous database version, so that the
 * next load has to upgrade them. With `breakOne` the upgrade of one team throws, and `copies`
 * adds that many copies of the first team, to make the upgrade take longer.
 * Returns the original database name and the ids of all teams.
 */
const downgradeTeams = (page: Page, options: { breakOne?: boolean; copies?: number }) =>
  page.evaluate(async ({ breakOne = false, copies = 0 }) => {
    const done = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const finished = (tx: IDBTransaction) =>
      new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });

    const internal = await done(indexedDB.open("rxdb-dexie-ballgame--0--_rxdb_internal"));
    const meta = internal.transaction("docs", "readwrite").objectStore("docs");
    const current = (await done(meta.getAll())).find((doc) => /\|teams-\d+$/.test(doc.id));
    const version = current.data.version;
    const old = JSON.parse(JSON.stringify(current).replaceAll(`teams-${version}`, "teams-1"));
    old.data.version = 1;
    old.data.schema.version = 1;
    await done(meta.put(old));
    await done(meta.delete(current.id));
    internal.close();

    const source = await done(indexedDB.open(`rxdb-dexie-ballgame--${version}--teams`));
    const opening = indexedDB.open("rxdb-dexie-ballgame--1--teams", source.version);
    opening.onupgradeneeded = () => {
      for (const name of source.objectStoreNames) {
        const from = source.transaction(name).objectStore(name);
        const { keyPath, autoIncrement } = from;
        const to = opening.result.createObjectStore(name, { keyPath, autoIncrement });
        for (const index of from.indexNames) {
          const { keyPath: path, unique, multiEntry } = from.index(index);
          to.createIndex(index, path, { unique, multiEntry });
        }
      }
    };
    const target = await done(opening);

    const teams = await done(source.transaction("docs").objectStore("docs").getAll());
    for (let i = 0; i < copies; i++) {
      const name = `Copy ${i}`;
      const _meta = { lwt: teams[0]._meta.lwt + i / 100 };
      teams.push({
        ...teams[0],
        id: `ct_copy_${i}`,
        name,
        nameLowercase: name.toLowerCase(),
        _meta,
      });
    }
    const write = target.transaction("docs", "readwrite");
    teams.forEach((team, i) => {
      write.objectStore("docs").put(breakOne && i === 0 ? { ...team, autogen: "broken" } : team);
    });
    await finished(write);
    const clear = source.transaction([...source.objectStoreNames], "readwrite");
    for (const name of source.objectStoreNames) clear.objectStore(name).clear();
    await finished(clear);
    const name = source.name;
    source.close();
    target.close();
    return { name, ids: teams.map((team) => String(team.id)).sort() };
  }, options);

/** Repairs the team that `downgradeTeams` broke, as an app version with a fix would cope. */
const repairTeam = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open("rxdb-dexie-ballgame--1--teams");
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction("docs", "readwrite");
    const all = tx.objectStore("docs").getAll();
    all.onsuccess = () =>
      all.result.forEach(({ autogen, ...team }) =>
        tx.objectStore("docs").put(autogen === "broken" ? team : { ...team, autogen }),
      );
    await new Promise((resolve) => (tx.oncomplete = resolve));
    db.close();
  });

const teamsShown = (page: Page) => page.getByTestId("custom-team-list-item");

test.describe("Database upgrades", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
  });

  test("a failed upgrade keeps the data, hides JSON download, and recovers when fixed", async ({
    page,
  }) => {
    const { ids } = await downgradeTeams(page, { breakOne: true });

    await page.goto("/teams");
    await expect(page.getByTestId("data-upgrade-failed")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("download-data-copy")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /download/i })).toHaveCount(0);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByTestId("data-upgrade-failed")).toBeVisible({ timeout: 15_000 });

    await expect(page.getByTestId("data-upgrade-failed").getByRole("status")).toContainText(
      "Your data hasn't changed",
    );

    await repairTeam(page);
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(teamsShown(page)).toHaveCount(ids.length, { timeout: 15_000 });
    await expect(teamsShown(page).getByText("Visitors")).toBeVisible();
    await expect(teamsShown(page).getByText("Locals")).toBeVisible();
  });

  test("starting over needs a confirmation and then works", async ({ page }) => {
    await downgradeTeams(page, { breakOne: true });
    await page.goto("/teams");

    await page.getByTestId("erase-data").click();
    await page.getByRole("button", { name: "Keep my data" }).click();
    await expect(page.getByTestId("confirm-erase-data")).toHaveCount(0);

    await page.getByTestId("erase-data").click();
    await page.getByTestId("confirm-erase-data").click();
    await page.waitForURL("/");
    await page.goto("/teams");
    await expect(page.getByTestId("manage-teams-create-button")).toBeVisible({ timeout: 15_000 });
    // resetAppState keeps the starter teams away.
    await expect(teamsShown(page)).toHaveCount(0);
  });

  test("two tabs that upgrade at the same time lose nothing", async ({ page, context }) => {
    const { ids, name } = await downgradeTeams(page, { copies: 400 });
    const other = await context.newPage();

    await page.goto("/teams", { waitUntil: "commit" });
    await other.goto("/teams", { waitUntil: "commit" });
    // Both tabs must see the full collection before either reloads. Only the
    // first page of clubs is mounted, so also check the stored IDs below.
    const checkList = async (tab: Page) => {
      await expect(tab.getByText(`${ids.length} teams`, { exact: true })).toBeVisible({
        timeout: 30_000,
      });
      await expect(teamsShown(tab)).toHaveCount(8);
    };
    for (const tab of [page, other]) await checkList(tab);
    await other.close();
    await page.reload();

    await checkList(page);
    const stored = await page.evaluate(async (database) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const open = indexedDB.open(database);
        open.onsuccess = () => resolve(open.result);
        open.onerror = () => reject(open.error);
      });
      const keys = db.transaction("docs").objectStore("docs").getAllKeys();
      db.close();
      return new Promise<string[]>((resolve, reject) => {
        keys.onsuccess = () => resolve(keys.result.map(String).sort());
        keys.onerror = () => reject(keys.error);
      });
    }, name);
    expect(stored).toEqual(ids);
    const pages = page.getByRole("navigation", { name: "Team pages" });
    await pages.getByRole("button", { name: /Next/ }).click();
    await expect(pages).toContainText("2 of 51");
    await page.getByRole("searchbox", { name: "Find a team" }).fill("Copy 399");
    await expect(teamsShown(page)).toHaveCount(1);
    await expect(teamsShown(page)).toContainText("Copy 399");
  });
});
