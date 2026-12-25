/** Balls in play are fielded by real players, and the page shows it. */
import { expect, test } from "@playwright/test";

import {
  dispatchClickUntil,
  importTeamsFixture,
  openPlayer,
  resetAppState,
  showEveryPitch,
  startGameViaPlayBall,
} from "../utils/helpers";

const SPEED_INSTANT = "0";

test.describe("Hits and fielding", () => {
  test("a full game ends with fielded plays in the log, errors and weather on the scoreboard", async ({
    page,
  }, testInfo) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    await page.addInitScript((speed) => localStorage.setItem("speed", speed), SPEED_INSTANT);
    await startGameViaPlayBall(page, { seed: "fielding1" });
    await expect(page.getByTestId("weather")).toContainText(/\d+ degrees/);
    await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 60_000 });

    const scoreboard = page.getByTestId("scoreboard");
    await expect(scoreboard.getByRole("columnheader", { name: "Errors" })).toBeVisible();
    const overflow = await scoreboard.evaluate((el) => el.scrollWidth - el.clientWidth);
    expect(overflow, "a nine-inning scoreboard fits without scrolling").toBeLessThanOrEqual(1);

    await showEveryPitch(page);
    const log = page.getByTestId("play-by-play-log");
    await expect(log).toContainText(/(grounder|line drive|fly ball|pop-up) to/i);
    await testInfo.attach("game", { body: await page.screenshot(), contentType: "image/png" });
    // WebKit reports this for the theme recording even when the game itself has finished.
    expect(
      pageErrors.filter((message) => !message.includes("due to access control checks")),
    ).toEqual([]);
  });

  test("a player's fielding can be set in the team editor and sticks", async ({ page }) => {
    await resetAppState(page);
    await importTeamsFixture(page, "fixture-teams.json", { minTeams: 1 });
    await page.goto("/teams");
    const openEditor = async () => {
      await page.getByTestId("custom-team-edit-button").first().click();
      await expect(page.getByTestId("custom-team-save-button")).toBeVisible();
      await openPlayer(page);
      await page.getByTestId("player-tab-ratings").click();
    };
    await openEditor();

    const slider = page.getByRole("slider", { name: /fielding/i }).first();
    await slider.scrollIntoViewIfNeeded();
    await expect(page.getByText(/estimated for this player/i).first()).toBeVisible();
    // This hitter's points all went into the bat, so a better glove is over the cap.
    await slider.fill("91");
    await expect(page.getByText(/over cap/i).first()).toBeVisible();
    await slider.fill("31");

    await page.getByTestId("custom-team-player-done").click();
    const save = page.getByTestId("custom-team-save-button");
    await dispatchClickUntil(save, async () => {
      await expect(save).not.toBeVisible({ timeout: 5_000 });
    });
    await openEditor();
    await expect(page.getByRole("slider", { name: /fielding/i }).first()).toHaveValue("31");
  });
});
