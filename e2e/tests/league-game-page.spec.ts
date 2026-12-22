import { expect, type Page, test } from "@playwright/test";

import { createMixedManagedSeason, resetAppState } from "../utils/helpers";

/** The pitch the kept league game is at, after asking the page to keep it now. */
const pitchesKept = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const kept = JSON.parse(localStorage.getItem("seasonGameInProgress") ?? "null");
    return Number(kept?.stateSnapshot.state.pitchKey ?? -1);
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

  test("an address alone never starts a game, nor plays a finished one again", async ({ page }) => {
    await openNextGame(page, "watch");
    const address = page.url();
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("season-schedule")).toBeVisible();
    await page.evaluate(() => localStorage.removeItem("seasonGameInProgress"));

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
