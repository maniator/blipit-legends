import { expect, type Page, test } from "@playwright/test";

import {
  createMixedManagedSeason,
  resetAppState,
  skipDrawing,
  startGameViaPlayBall,
} from "../utils/helpers";

/** Full names. Phones show short ones, which change once the teams have been read. */
const teamNames = (page: Page) =>
  page
    .getByTestId("scoreboard")
    .locator("tbody tr td:first-child")
    .evaluateAll((cells) => cells.map((cell) => cell.getAttribute("title")));

/** The pitch the kept season game is at, after asking the page to keep it now. */
const pitchesKept = (page: Page) =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const kept = JSON.parse(localStorage.getItem("seasonGameInProgress") ?? "null");
    return Number(kept?.stateSnapshot.state.pitchKey ?? -1);
  });

/**
 * A game must never open as a dead "Unknown Team" screen: every way back into /game either
 * brings the game back or says that there is none.
 */
test.describe("Stuck games", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("a save made in the first moments of a game can be loaded", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "early1" });
    const teams = await teamNames(page);
    await page.getByTestId("back-to-home-button").click();
    await page.getByTestId("home-load-saves-button").click();
    await page.getByTestId("load-save-button").first().click();

    await expect.poll(() => teamNames(page)).toEqual(teams);
    await expect(page.getByTestId("no-game-new-game-button")).toHaveCount(0);
  });

  for (const view of ["classic", "broadcast"]) {
    test(`a game reloaded before its first half inning ends keeps going (${view})`, async ({
      page,
    }) => {
      // Two 3D starts are slow without a graphics card, and this is about the game, not the picture.
      if (view === "broadcast") {
        test.setTimeout(180_000);
        await skipDrawing(page);
      }
      await page.addInitScript(
        (view) => localStorage.setItem("gameView", JSON.stringify(view)),
        view,
      );
      await startGameViaPlayBall(page, { seed: "early-reload" });

      await page.reload();

      const score =
        view === "classic"
          ? page.getByTestId("scoreboard")
          : page.getByTestId("broadcast-scorebug");
      await expect(score).toContainText(view === "classic" ? "Visitors" : "VIS", {
        timeout: view === "classic" ? 30_000 : 90_000,
      });
      await expect(page.getByText("Unknown Team")).toHaveCount(0);
    });
  }

  test("a game reloaded before its first save is written starts again", async ({ page }) => {
    // Until the reload no save can be written, as on a slow phone that has not come to it yet.
    await page.addInitScript(() => {
      if (sessionStorage.getItem("savesWork")) return;
      const { transaction } = IDBDatabase.prototype;
      IDBDatabase.prototype.transaction = function (stores, mode, options) {
        if (mode === "readwrite" && /saves/.test(this.name) && location.pathname === "/game") {
          throw new Error("not yet");
        }
        return transaction.call(this, stores, mode, options);
      };
    });
    await startGameViaPlayBall(page, { seed: "early-reload" });
    const teams = await teamNames(page);
    await page.evaluate(() => sessionStorage.setItem("savesWork", "1"));

    await page.reload();

    await expect.poll(() => teamNames(page)).toEqual(teams);
    await expect(page.getByTestId("no-game-new-game-button")).toHaveCount(0);
    // It is saved now, so another reload continues it.
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("gameBeingSaved")), {
        timeout: 15_000,
      })
      .toBeNull();
    await page.reload();
    await expect.poll(() => teamNames(page)).toEqual(teams);
  });

  test("a season game continues after the page is reloaded", async ({ page }) => {
    await createMixedManagedSeason(page);
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    const teams = await teamNames(page);
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(0);

    await page.reload();

    await expect.poll(() => teamNames(page)).toEqual(teams);
    // Continued, not started again: the first write after a fresh start is at pitch 0.
    expect(await pitchesKept(page)).toBeGreaterThan(0);
    await expect(page.getByTestId("no-game-new-game-button")).toHaveCount(0);
  });

  test("a season game continues from the season page after the app is reopened", async ({
    page,
  }) => {
    await createMixedManagedSeason(page);
    const seasonUrl = page.url();
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(5);

    await page.goto(seasonUrl);
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();

    await expect(page.getByTestId("scoreboard")).toBeVisible();
    expect(await pitchesKept(page)).toBeGreaterThan(5);
  });

  test("the game page says so when there is no game", async ({ page }) => {
    await page.goto("/game");
    await page.getByTestId("no-game-new-game-button").click();
    await expect(page.getByTestId("exhibition-setup-page")).toBeVisible();
  });
});
