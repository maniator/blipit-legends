import { expect, type Page, test } from "@playwright/test";

import { createMixedManagedSeason, pitchesKept, resetAppState } from "../utils/helpers";

const dropKeptGames = (page: Page) =>
  page.evaluate(() => {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith("seasonGameInProgress:")) localStorage.removeItem(key);
    }
  });

/**
 * Stores the kept league game as a save, the way earlier versions let players do from the game
 * itself. League games no longer have a saves button, but those saves are still on their devices.
 */
const storeAsEarlierSave = (page: Page) =>
  page.evaluate(async () => {
    const key = `seasonGameInProgress:${localStorage.getItem("seasonGameWasLast")}`;
    const { seed, setup: kept, stateSnapshot } = JSON.parse(localStorage.getItem(key) ?? "null");
    // Such a save knows its league game only by the id in its state, not from its setup.
    const setup = { ...kept, seasonGameId: undefined };
    const now = Date.now();
    const save = {
      id: "save_from_an_earlier_version",
      name: "League game kept as a save",
      seed,
      homeTeamId: setup.homeTeam,
      awayTeamId: setup.awayTeam,
      createdAt: now,
      updatedAt: now,
      progressIdx: stateSnapshot.state.pitchKey,
      setup,
      stateSnapshot,
      schemaVersion: 1,
      // What RxDB adds to a record of its own.
      _deleted: "0",
      _rev: "1-e2e",
      _meta: { lwt: now },
      _attachments: {},
    };
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("rxdb-dexie-ballgame--0--saves");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction("docs", "readwrite");
      transaction.objectStore("docs").put(save);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
    db.close();
  });

const openNextGame = async (page: Page, button: "play" | "watch") => {
  await page.getByTestId("simulate-day-button").click();
  await page.getByTestId(`${button}-next-game-button`).click();
  await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
  await expect(page).toHaveURL(/\/game\/league\/[^/]+$/);
};

/** Each league game has its own address, which leads back to its schedule. */
test.describe("League game page", { tag: "@league" }, () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await createMixedManagedSeason(page, { name: "Harbor Summer" });
  });

  test("a managed game keeps its address and Manager Mode over a reload", async ({ page }) => {
    await openNextGame(page, "play");
    const address = page.url();
    const managerMode = page.getByTestId("manager-mode-toggle");
    await expect(managerMode).toBeChecked();
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(0);

    await page.reload();

    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expect(page).toHaveURL(address);
    await expect(managerMode).toBeChecked();
    // Continued, not started again: a fresh start is kept at pitch 0.
    expect(await pitchesKept(page)).toBeGreaterThan(0);
  });

  test("only the player's own team can be managed", async ({ page }) => {
    const own = await page.getByText("Your team:").locator("strong").innerText();
    await openNextGame(page, "play");
    const team = page.getByTestId("managed-team-name");
    const expectOwnTeam = async () => {
      await expect(team).toHaveText(own);
      await expect(page.getByRole("combobox", { name: "Team" })).toHaveCount(0);
      await page.getByRole("button", { name: "Substitution", exact: true }).click();
      await expect(page.getByTestId("substitution-panel")).toContainText(`${own} Substitutions`);
      await page.getByLabel("Close substitution panel").click();
    };
    await expectOwnTeam();
    await page.getByTestId("manager-mode-toggle").uncheck();
    await page.getByTestId("manager-mode-toggle").check();
    await expectOwnTeam();

    // A game left on an older version, where the other team could be picked.
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(0);
    const address = page.url();
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("season-schedule")).toBeVisible();
    await page.evaluate(() => {
      const key = `seasonGameInProgress:${localStorage.getItem("seasonGameWasLast")}`;
      const kept = JSON.parse(localStorage.getItem(key)!);
      kept.setup.managedTeam = 1 - kept.setup.managedTeam;
      localStorage.setItem(key, JSON.stringify(kept));
      localStorage.setItem("managedTeam", String(kept.setup.managedTeam));
    });
    await page.goto(address);
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expectOwnTeam();
  });

  test("leaving leads to the schedule, and the game continues from there", async ({ page }) => {
    await openNextGame(page, "watch");
    const address = page.url();
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(5);
    await expect(page.getByTestId("back-to-home-button")).toHaveText("← Schedule");
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("season-schedule")).toBeVisible();

    await page.getByTestId(`watch-game-${address.split("/").pop()}`).click();
    await expect(page).toHaveURL(address);
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    expect(await pitchesKept(page)).toBeGreaterThan(5);

    // The plain game address brings the last game back too, at its own address.
    await page.goto("/game");
    await expect(page).toHaveURL(address);
    await expect(page.getByTestId("scoreboard")).toBeVisible();
  });

  test("two games that were left both go on where they were", async ({ page }) => {
    await page.goto(`${page.url()}/schedule`);
    const playButton = page.locator('[data-testid^="play-game-"]');
    await expect(playButton).toHaveCount(1);
    const managed = (await playButton.getAttribute("data-testid"))!.slice("play-game-".length);
    const watched = await page
      .locator('[data-testid^="watch-game-"]')
      .evaluateAll(
        (buttons, own) =>
          buttons
            .map((b) => b.getAttribute("data-testid")!.slice("watch-game-".length))
            .find((id) => id !== own)!,
        managed,
      );
    const playUntilLeft = async (button: string, id: string, leave: () => Promise<unknown>) => {
      await page.getByTestId(`${button}-game-${id}`).click();
      await expect.poll(() => pitchesKept(page, id), { timeout: 30_000 }).toBeGreaterThan(5);
      await leave();
      await expect(page.getByTestId(`${button}-game-${id}`)).toContainText("Continue");
      return pitchesKept(page, id);
    };

    const backButton = () => page.goBack();
    const scheduleButton = () => page.getByTestId("back-to-home-button").click();
    const managedAt = await playUntilLeft("play", managed, backButton);
    const watchedAt = await playUntilLeft("watch", watched, scheduleButton);
    await page.reload();
    await expect(page.getByTestId(`play-game-${managed}`)).toHaveText("Continue");
    expect(await pitchesKept(page, managed)).toBe(managedAt);
    expect(await pitchesKept(page, watched)).toBe(watchedAt);

    await page.getByTestId(`play-game-${managed}`).click();
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await expect(page.getByTestId("manager-mode-toggle")).toBeChecked();
    expect(await pitchesKept(page, managed)).toBeGreaterThanOrEqual(managedAt);
  });

  test("the season page continues a left game, and asks before simulating it", async ({ page }) => {
    await openNextGame(page, "play");
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(5);
    const left = await pitchesKept(page);
    await page.getByTestId("back-to-home-button").click();
    await page.getByRole("button", { name: "Back to season" }).click();
    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByTestId("next-game-ready-msg")).toContainText("waits in inning");
    await expect(page.getByTestId("play-next-game-button")).toContainText("Continue");

    const asked: string[] = [];
    page.once("dialog", (dialog) => {
      asked.push(dialog.message());
      return dialog.dismiss();
    });
    await page.getByTestId("auto-sim-next-game-button").click();
    // Looking for games that were left takes a moment.
    await expect.poll(() => asked).toEqual([expect.stringContaining("from the start")]);
    await page.getByTestId("play-next-game-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    expect(await pitchesKept(page)).toBeGreaterThanOrEqual(left);
  });

  test("an address alone never starts a game, nor plays a finished one again", async ({ page }) => {
    await page.goto(`${page.url()}/schedule`);
    const watchButton = page.locator('[data-testid^="watch-game-"]').first();
    const id = (await watchButton.getAttribute("data-testid"))!.slice("watch-game-".length);
    const address = `/game/league/${id}`;

    await page.goto(address);
    const notice = page.getByTestId("league-game-notice");
    await expect(notice).toContainText("This game hasn't been played yet.");
    await expect(page.getByTestId("scoreboard")).toHaveCount(0);

    await notice.getByRole("button", { name: "← Schedule" }).click();
    await page.getByRole("button", { name: /back/i }).first().click();
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("auto-sim-next-game-button").click();
    await expect(page.getByText("Day 2 / 14")).toBeVisible({ timeout: 30_000 });

    await page.goto(address);
    await expect(notice).toContainText("Final score.");
    await expect(page.getByTestId("scoreboard")).toHaveCount(0);
    await notice.getByRole("button", { name: "Go to the schedule" }).click();
    await expect(page.getByTestId("season-schedule")).toBeVisible();
  });

  test("a finished game stays finished when the page is reloaded at once", async ({ page }) => {
    await page.evaluate(() => {
      localStorage.setItem("speed", "0");
      localStorage.setItem("_e2eNoInningPause", "1");
    });
    await openNextGame(page, "watch");
    await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 90_000 });
    // Runs, hits and errors end each team's line.
    const runs = (await page.getByTestId("scoreboard").getByRole("row").allInnerTexts())
      .map((row) => row.trim().split(/\s+/).slice(-3))
      .filter((cells) => cells.every((cell) => /^\d+$/.test(cell)))
      .map(([run]) => run);
    expect(runs).toHaveLength(2);
    // A tester who reloaded here on the earlier engine was sent back to the ninth inning.
    await page.reload();

    await expect(page.getByText("Final score.")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("scoreboard")).toHaveCount(0);
    await page.getByRole("button", { name: "Go to the schedule" }).click();
    const results = page.getByRole("link", { name: /Open the box score/ });
    await expect(results.filter({ hasText: runs.join("–") })).not.toHaveCount(0);
  });

  test("a tapped manager notification goes to the tab with the game", async ({
    page,
    context,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Only Chromium lets a test reach the service worker.");
    await openNextGame(page, "play");
    // A browser tells the worker the address a tab was loaded at, not the one it moved on to.
    await page.reload();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    const otherTab = await context.newPage();
    await otherTab.goto("/leagues");
    await otherTab.evaluate(() => navigator.serviceWorker.ready);

    const received = (tab: Page) =>
      tab.evaluate(() => (window as unknown as { taps: string[] }).taps);
    for (const tab of [page, otherTab]) {
      await tab.evaluate(() => {
        const taps: string[] = [];
        Object.assign(window, { taps });
        navigator.serviceWorker.addEventListener("message", ({ data }) => {
          if (data?.type === "NOTIFICATION_ACTION") taps.push(data.action);
        });
        navigator.serviceWorker.startMessages();
      });
    }

    // Headless browsers show no notifications, so the worker is told of a tap directly.
    const [worker] = context.serviceWorkers();
    await worker.evaluate(() => {
      const tap = Object.assign(new Event("notificationclick"), {
        action: "",
        notification: { tag: "manager-decision", close: () => {} },
        waitUntil: () => {},
      });
      self.dispatchEvent(tap);
    });

    await expect.poll(() => received(page)).toEqual(["focus"]);
    expect(await received(otherTab)).toEqual([]);
  });

  test("a season keeps the name it was given, and can be renamed", async ({ page }) => {
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toContainText("Harbor Summer");
    await page.getByTestId("rename-season-button").click();
    await page.getByTestId("season-name-input").fill("Harbor Autumn");
    await page.getByTestId("season-name-input").press("Enter");
    await expect(heading).toContainText("Harbor Autumn");
    await page.reload();
    await expect(heading).toContainText("Harbor Autumn");
  });
});

/**
 * Only games on the earlier engine have a save of a league game, so the new one is kept from
 * loading here.
 */
test.describe("Saves of league games on the earlier engine", { tag: "@league" }, () => {
  test.use({ serviceWorkers: "block" });
  test.beforeEach(async ({ page }) => {
    await page.route(/engineAdapter-.*\.js/, (route) => route.abort());
    await resetAppState(page);
    await createMixedManagedSeason(page, { name: "Harbor Summer" });
  });

  test("a save of a league game that is over stays a copy over a reload", async ({ page }) => {
    await openNextGame(page, "watch");
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(5);
    await expect(page.getByTestId("saves-button")).toHaveCount(0);
    await storeAsEarlierSave(page);
    await page.goto("/leagues");
    await page.getByTestId("abandon-season-button").click();
    await page.getByTestId("confirm-abandon-season").click();
    await expect(page.getByTestId("abandon-season-button")).toHaveCount(0);

    await page.goto("/saves");
    await expect(page.getByTestId("slot-league")).toHaveText("League game");
    await page.getByTestId("load-save-button").first().click();

    const note = page.getByText("Copy of a league game");
    await expect(note).toBeVisible();
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await page.reload();
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await expect(note).toBeVisible();
  });

  test("a league game loaded from Saves goes on as the league game", async ({ page }) => {
    await openNextGame(page, "play");
    const address = page.url();
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(5);
    await storeAsEarlierSave(page);
    await page.goto("/saves");
    // Without what was kept, only the save can bring the game back.
    await dropKeptGames(page);

    await page.getByTestId("load-save-button").first().click();

    await expect(page).toHaveURL(address);
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("manager-mode-toggle")).toBeChecked();
    await expect(page.getByTestId("back-to-home-button")).toHaveText("← Schedule");
    expect(await pitchesKept(page)).toBeGreaterThan(5);
  });
});
