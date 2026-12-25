import { expect, type Page, test } from "@playwright/test";

import {
  loadFirstSave,
  openSavesModal,
  resetAppState,
  saveCurrentGame,
  showEveryPitch,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

/** Pitches thrown in the exhibition game on screen, as the page keeps it when it goes away. */
const pitchNow = (page: Page): Promise<number> =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const left = JSON.parse(sessionStorage.getItem("gameLeft") ?? "null");
    return Number(left?.stateSnapshot.state.pitchKey ?? -1);
  });

test.describe("Save / Load", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("can save and see the save appear in the list", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "saveme1" });
    await waitForLogLines(page, 5);
    await saveCurrentGame(page);
    // Verify at least one save item is visible in the modal.
    // Note: startGameViaPlayBall auto-creates a save on game start, and
    // saveCurrentGame creates a second explicit save (currentSaveId is null
    // the first time), so the modal will show ≥ 1 item.
    await expect(
      page.getByTestId("saves-modal").getByTestId("saves-list-item").first(),
    ).toBeVisible({
      timeout: 10_000,
    });
  });

  test("loading a save restores the scoreboard", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "saveme2" });
    await waitForLogLines(page, 5);
    await saveCurrentGame(page);

    // Close the modal and wait for more progress
    await page.getByRole("button", { name: /close/i }).click();
    await waitForLogLines(page, 10);

    // Load the save back
    await loadFirstSave(page);

    // Scoreboard should be visible after load
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
  });

  test("a loaded game keeps its umpires", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "saveme4" });
    await waitForLogLines(page, 3);
    const plateUmpire = page.getByTestId("plate-umpire");
    // Folded away, so not shown.
    const name = (await plateUmpire.textContent())!;
    expect(name).not.toBe("");
    await saveCurrentGame(page);
    await page.getByRole("button", { name: /close/i }).click();

    await page.reload();
    await expect(plateUmpire).toHaveText(name, { timeout: 15_000 });
  });

  test("autoplay continues after loading a save", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "saveme3" });
    await waitForLogLines(page, 5);
    await saveCurrentGame(page);
    await page.getByRole("button", { name: /close/i }).click();

    await loadFirstSave(page);

    // Expand the log if collapsed
    await showEveryPitch(page);

    // Capture baseline count immediately after load, then assert it grows —
    // this proves autoplay is actually generating new events, not just that
    // the restored state already had entries.
    const logEntries = page.getByTestId("play-by-play-log").locator("[data-log-index]");
    const baselineCount = await logEntries.count();
    await expect(async () => {
      expect(await logEntries.count()).toBeGreaterThan(baselineCount);
    }).toPass({ timeout: 30_000, intervals: [500, 1000, 1000] });
  });

  test("saves modal close button dismisses the dialog", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "saveme4" });
    await openSavesModal(page);
    await expect(page.getByTestId("saves-modal")).toBeVisible();
    await page.getByRole("button", { name: /close/i }).click();
    await expect(page.getByTestId("saves-modal")).not.toBeVisible({ timeout: 5_000 });
  });

  test("a game that nobody saved by hand is kept, and goes on from the list", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "autosave" });
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(8);
    await page.goto("/saves");
    // As after closing the browser: only the database still knows the game.
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();

    const saves = page.getByTestId("saves-list-item");
    await expect(saves).toHaveCount(1);
    await expect(saves).toContainText("· Inning 1");
    await saves.getByTestId("load-save-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
    // The database may be a pitch or two behind what the page had noted.
    await expect.poll(() => pitchNow(page)).toBeGreaterThan(5);
  });

  test("saved games remain local after reload and can still be loaded", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "local-save" });
    await waitForLogLines(page, 5);
    await saveCurrentGame(page);

    await page.goto("/saves");
    await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("saves-list-item").first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("export-save-button")).toHaveCount(0);

    await page.getByTestId("load-save-button").first().click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
  });
});
