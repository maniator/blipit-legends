import { expect, test } from "@playwright/test";

import {
  goAhead,
  importTeamsFixture,
  openSavesModal,
  resetAppState,
  saveCurrentGame,
  seedSaveFixture,
  startGameViaPlayBall,
  waitForLogLines,
  waitForNewGameDialog,
} from "../utils/helpers";
import { loadSaveByName } from "../utils/helpers.saves";

/**
 * Modal / dialog smoke tests — verify open/close behavior, form state,
 * and one representative destructive action for each key dialog in the app.
 *
 * These tests run across all non-determinism viewport projects so we catch
 * any layout issues that might prevent a button from being reachable.
 */
test.describe("Modals", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  // ── New Game setup ────────────────────────────────────────────────────────

  test.describe("New Game setup", () => {
    test("opens via New Game button and shows Play Ball button", async ({ page }) => {
      await waitForNewGameDialog(page);
      await expect(page.getByTestId("exhibition-setup-page")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("play-ball-button")).toBeVisible();
    });

    test("submitting the form (Play Ball!) navigates to the game", async ({ page }) => {
      await startGameViaPlayBall(page, { seed: "modal0" });
      await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
    });
  });

  // ── Saves modal ────────────────────────────────────────────────────────────

  test.describe("Saves modal", () => {
    test("shows local saves without JSON transfer controls", async ({ page }) => {
      await startGameViaPlayBall(page, { seed: "modal1" });
      await openSavesModal(page);
      const modal = page.getByTestId("saves-modal");
      await expect(modal).toBeVisible();
      await expect(modal.getByTestId("load-save-button").first()).toBeVisible();
      for (const testId of [
        "import-save-textarea",
        "import-save-button",
        "import-save-file-input",
        "import-history-file-input",
        "export-save-button",
      ]) {
        await expect(modal.getByTestId(testId)).toHaveCount(0);
      }
    });

    test("Close button dismisses the modal", async ({ page }) => {
      await startGameViaPlayBall(page, { seed: "modal2" });
      await openSavesModal(page);
      await expect(page.getByTestId("saves-modal")).toBeVisible();
      await page.getByRole("button", { name: /close/i }).click();
      await expect(page.getByTestId("saves-modal")).not.toBeVisible({ timeout: 5_000 });
    });

    test("delete button removes a save from the list", async ({ page }) => {
      await startGameViaPlayBall(page, { seed: "modal4" });
      await waitForLogLines(page, 5);
      await saveCurrentGame(page);

      // The save is stored a moment after the click. A game has one.
      const modal = page.getByTestId("saves-modal");
      const listItems = modal.locator("li");
      await expect(async () => {
        expect(await listItems.count()).toBeGreaterThanOrEqual(1);
      }).toPass({ timeout: 10_000 });
      const countBefore = await listItems.count();

      // Click the delete button on the first save.
      await listItems
        .first()
        .getByRole("button", { name: /delete save/i })
        .click();
      await goAhead(page);

      // The list should have one fewer item after deletion.
      await expect(async () => {
        expect(await listItems.count()).toBeLessThan(countBefore);
      }).toPass({ timeout: 10_000 });
    });
  });

  // ── Regression: load-from-modal autoplay + save ───────────────────────────
  //
  // These tests guard the two bugs fixed in this PR:
  //   1. The autoplay tick-chain died when a save was loaded via the in-game modal
  //      while the previous game was already finished (stale gameStateRef guard).
  //   2. Clicking "Save current game" after a modal load threw a DataCloneError
  //      because `dispatch` leaked into the stored state snapshot.

  test.describe("Modal load regression", () => {
    test("autoplay continues after loading a save from the in-game modal", async ({ page }) => {
      await importTeamsFixture(page, "fixture-teams.json");
      await seedSaveFixture(page, "sample-save.json", ({ header }) => {
        header["name"] = "E2E modal fixture";
      });
      // Start a fresh game so the scheduler is running.
      await startGameViaPlayBall(page, { seed: "regr-autoplay" });
      await waitForLogLines(page, 5);

      // Snapshot the log entry count before the modal load.
      const linesBefore = await page
        .getByTestId("play-by-play-log")
        .locator("[data-log-index]")
        .count();

      // Load a locally persisted fixture through the normal in-game Saves modal.
      await openSavesModal(page);
      await loadSaveByName(page, "E2E modal fixture");

      // After the modal load the scheduler must resume — new log entries must
      // appear within a reasonable timeout.
      await expect(async () => {
        const linesAfter = await page
          .getByTestId("play-by-play-log")
          .locator("[data-log-index]")
          .count();
        expect(linesAfter).toBeGreaterThan(linesBefore);
      }).toPass({ timeout: 20_000 });
    });

    test("saving after loading from the in-game modal succeeds without DataCloneError", async ({
      page,
    }) => {
      await importTeamsFixture(page, "fixture-teams.json");
      await seedSaveFixture(page, "sample-save.json", ({ header }) => {
        header["name"] = "E2E modal fixture";
      });
      // Start a fresh game, then load a different save via the in-game modal.
      await startGameViaPlayBall(page, { seed: "regr-dataclone" });
      await waitForLogLines(page, 5);
      await openSavesModal(page);
      await loadSaveByName(page, "E2E modal fixture");

      // Open the saves modal and trigger a save of the restored game.
      // If dispatch leaked into the stored snapshot this would throw DataCloneError
      // and the log would show "Failed to save game: …" instead of "Game saved!".
      await openSavesModal(page);
      await page.getByTestId("save-game-button").click();

      await expect(page.getByTestId("play-by-play-log")).toContainText("Game saved!", {
        timeout: 10_000,
      });
      const logText = await page.getByTestId("play-by-play-log").textContent();
      expect(logText).not.toContain("Failed to save game");
    });

    // This test uses the exact save + teams that the user reported in the PR comment
    // (Boston Pioneers vs Portland Dynamo, Inning 8). Both teams must be present
    // in local storage before loading the save.
    test("exact user-reported save loads and autoplay resumes (regression: inning-8 custom teams)", async ({
      page,
    }) => {
      // Seed the custom teams and save into local persistence before starting any game.
      await resetAppState(page);
      await importTeamsFixture(page, "pr-regression-teams.json");
      await seedSaveFixture(page, "pr-regression-inning8-save.json", ({ header }) => {
        header["name"] = "E2E inning eight fixture";
      });

      // Start a game with fixture teams so the scheduler is running.
      await startGameViaPlayBall(page, { seed: "regr-pr-save" });
      await waitForLogLines(page, 5);

      const linesBefore = await page
        .getByTestId("play-by-play-log")
        .locator("[data-log-index]")
        .count();

      // Load the exact user-reported inning-8 save via the in-game modal.
      await openSavesModal(page);
      await loadSaveByName(page, "E2E inning eight fixture");

      // Autoplay must resume after the modal load.
      await expect(async () => {
        const linesAfter = await page
          .getByTestId("play-by-play-log")
          .locator("[data-log-index]")
          .count();
        expect(linesAfter).toBeGreaterThan(linesBefore);
      }).toPass({ timeout: 20_000 });

      // Saving must also succeed without DataCloneError.
      await openSavesModal(page);
      await page.getByTestId("save-game-button").click();
      await expect(page.getByTestId("play-by-play-log")).toContainText("Game saved!", {
        timeout: 10_000,
      });
    });
  });
});
