import { expect, test } from "@playwright/test";

import {
  goAhead,
  openSavesModal,
  resetAppState,
  saveCurrentGame,
  startGameViaPlayBall,
  waitForNewGameDialog,
} from "../utils/helpers";

test.describe("Home Screen", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("shows Home screen on app launch", async ({ page }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("home-new-game-button")).toBeVisible();
    await expect(page.getByTestId("home-load-saves-button")).toBeVisible();
    await expect(page.getByTestId("home-manage-teams-button")).toBeVisible();
  });

  test("html shell keeps lang=en", async ({ page }) => {
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("New Exhibition Game button navigates to exhibition setup page", async ({ page }) => {
    await waitForNewGameDialog(page);
    await expect(page.getByTestId("exhibition-setup-page")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("play-ball-button")).toBeVisible();
    // Home screen should no longer be visible
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });

  test("New Exhibition Game path leads to a working game", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-test1" });
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
  });

  test("Load Saved Game button navigates to /saves page", async ({ page }) => {
    await page.getByTestId("home-load-saves-button").click();
    await expect(page).toHaveURL(/\/saves/);
    await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
    // Home screen should no longer be visible
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });

  // ── Stranded-close guard ───────────────────────────────────────────────────

  test("Load Saved Game → back button returns to Home screen", async ({ page }) => {
    await page.getByTestId("home-load-saves-button").click();
    await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
    // Back button on saves page should route back to Home
    await page.getByTestId("saves-page-back-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("saves-page")).not.toBeVisible();
  });

  test("Load Saved Game → load a save → stays on game screen (regression guard)", async ({
    page,
  }) => {
    // First start a game, save it, and go back to Home.
    await startGameViaPlayBall(page, { seed: "load-saves-regression" });
    await saveCurrentGame(page);
    // Close the saves modal before navigating — the modal is still open after
    // saving and a showModal() dialog makes all elements outside it inert.
    await page.getByTestId("saves-modal-close-button").click();
    await expect(page.getByTestId("saves-modal")).not.toBeVisible({ timeout: 10_000 });
    // Navigate back to Home.
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });

    // Now enter via Load Saved Game path → saves page.
    await page.getByTestId("home-load-saves-button").click();
    await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Loading saves…")).not.toBeVisible({ timeout: 5_000 });

    // Load the save — should navigate to /game, NOT back to Home.
    await page.getByTestId("saves-page").getByTestId("load-save-button").first().click();
    await expect(page).toHaveURL(/\/game/);
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    // Critically: Home screen must NOT appear.
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });

  test("Exhibition setup shows a Back to Home button", async ({ page }) => {
    await waitForNewGameDialog(page);
    await expect(page.getByTestId("new-game-back-home-button")).toBeVisible({ timeout: 10_000 });
  });

  test("Exhibition setup Back to Home button returns to Home screen", async ({ page }) => {
    await waitForNewGameDialog(page);
    await page.getByTestId("new-game-back-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("exhibition-setup-page")).not.toBeVisible();
  });

  // ── Back to Home button ────────────────────────────────────────────────────

  test("Back to Home button is visible in game UI after starting a game", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-btn1" });
    await expect(page.getByTestId("back-to-home-button")).toBeVisible({ timeout: 10_000 });
  });

  test("Back to Home button returns to Home screen from an active game", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-btn2" });
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("scoreboard")).not.toBeVisible();
  });

  test("Back to Home button is visible before game starts (exhibition setup open)", async ({
    page,
  }) => {
    await waitForNewGameDialog(page);
    // The exhibition setup page has its own back button (new-game-back-home-button).
    await expect(page.getByTestId("new-game-back-home-button")).toBeVisible({ timeout: 10_000 });
  });

  test("normal in-game saves modal close button label is 'Close'", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-btn-close" });
    await openSavesModal(page);
    await expect(page.getByTestId("saves-modal-close-button")).toHaveText("Close");
  });

  test("Back to Home from Save/Load modal area works after opening Saves", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-btn3" });
    await openSavesModal(page);
    // Close the saves modal first, then use Back to Home
    await page.getByTestId("saves-modal-close-button").click();
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
  });

  // ── Manage Teams placeholder ──────────────────────────────────────────────

  test("Manage Teams button navigates to Manage Teams placeholder screen", async ({ page }) => {
    await page.getByTestId("home-manage-teams-button").click();
    await expect(page.getByTestId("manage-teams-screen")).toBeVisible({ timeout: 10_000 });
    // Home screen should no longer be visible
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });

  test("Manage Teams back button returns to Home screen", async ({ page }) => {
    await page.getByTestId("home-manage-teams-button").click();
    await expect(page.getByTestId("manage-teams-screen")).toBeVisible({ timeout: 10_000 });
    await page.getByTestId("manage-teams-back-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
  });

  // ── Home → New Game when a game is already active ──────────────────────────

  test("New Exhibition Game navigates to exhibition setup even when an active game already exists", async ({
    page,
  }) => {
    // Start a real game so the active-game session is created.
    await startGameViaPlayBall(page, { seed: "home-new-game-active" });
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });

    // Go back to Home — Resume Current Game button should appear.
    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("home-resume-current-game-button")).toBeVisible();

    // Click New Game — the Exhibition Setup page MUST open.
    await page.getByTestId("home-new-game-button").click();
    await expect(page.getByTestId("exhibition-setup-page")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("play-ball-button")).toBeVisible();
  });

  test("Resume Current Game returns to the in-progress game after going Home", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "home-resume-active" });
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("back-to-home-button").click();
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 10_000 });

    await page.getByTestId("home-resume-current-game-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });

  // Reported on 2026-12-22: after a reload only "Load Saved Game" led back to the game.
  test("Resume Current Game is still there after a reload, until the save is deleted", async ({
    page,
  }) => {
    await startGameViaPlayBall(page, { seed: "home-resume-reload" });
    await saveCurrentGame(page);
    await page.keyboard.press("Escape");
    await page.getByTestId("back-to-home-button").click();
    const resume = page.getByTestId("home-resume-current-game-button");
    await expect(resume).toBeVisible({ timeout: 10_000 });

    await page.reload();
    await expect(resume).toBeVisible({ timeout: 15_000 });
    await resume.click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("back-to-home-button").click();
    await expect(resume).toBeVisible({ timeout: 10_000 });
    await page.reload();
    await page.getByTestId("home-load-saves-button").click();
    const deletes = page.getByRole("button", { name: /delete save/i });
    await expect(deletes.first()).toBeVisible({ timeout: 15_000 });
    for (let left = await deletes.count(); left > 0; left--) {
      await deletes.first().click();
      await goAhead(page);
      await expect(deletes).toHaveCount(left - 1);
    }
    await expect(page.getByTestId("saves-page-back-to-game-button")).toHaveCount(0);
    await page.reload();
    await page.goto("/");
    await expect(page.getByTestId("home-new-game-button")).toBeVisible({ timeout: 15_000 });
    await expect(resume).toHaveCount(0);
  });

  // ── Help button ────────────────────────────────────────────────────────────

  test("Help button navigates to /help page", async ({ page }) => {
    await expect(page.getByTestId("home-help-button")).toBeVisible();
    await page.getByTestId("home-help-button").click();
    await expect(page).toHaveURL(/\/help/);
    await expect(page.getByRole("heading", { level: 1, name: "How to Play" })).toBeVisible({
      timeout: 10_000,
    });
    // Home screen should no longer be visible
    await expect(page.getByTestId("home-screen")).not.toBeVisible();
  });
});

test.describe("Studio link", () => {
  for (const recordingLine of [false, true]) {
    const nextTo = recordingLine ? "above the recording line" : "with nothing below it";
    test(`has room for a finger, ${nextTo}, and is clear of its neighbors`, async ({ page }) => {
      if (recordingLine) {
        await page.addInitScript(() => {
          const reporter = Object.assign(() => {}, { answer: "no", setAnswer: () => {} });
          Object.assign(window, { blipitReport: reporter });
        });
      }
      await page.goto("/");
      const link = page.getByTestId("home-studio-link");
      await expect(link).toBeVisible({ timeout: 15_000 });
      const change = page.getByRole("button", { name: /Screen recording is/ });
      await expect(change).toHaveCount(recordingLine ? 1 : 0);

      for (const [width, height] of [
        [320, 568],
        [393, 659],
        [430, 739],
        [667, 375],
        [915, 412],
      ]) {
        await page.setViewportSize({ width, height });
        const measured = await link.evaluate((studioLink) => {
          const home = document.querySelector('[data-testid="home-screen"]')!;
          home.scrollTo(0, home.scrollHeight);
          window.scrollTo(0, document.documentElement.scrollHeight);

          const text = studioLink.getBoundingClientRect();
          const area = getComputedStyle(studioLink, "::before");
          const top = text.top + (Number.parseFloat(area.top) || 0);
          const bottom = text.bottom - (Number.parseFloat(area.bottom) || 0);
          const center = text.left + text.width / 2;
          const report = document
            .querySelector('[data-testid="home-report-link"]')!
            .getBoundingClientRect();
          return {
            tall: bottom - top,
            tapsLand: [top + 1, bottom - 1].every(
              (y) => document.elementFromPoint(center, y) === studioLink,
            ),
            bottom,
            separate:
              report.right <= text.left ||
              text.right <= report.left ||
              report.bottom <= top ||
              bottom <= report.top,
            spaceBelow: innerHeight - bottom,
          };
        });
        const size = `${width}x${height}`;
        expect(measured.tall, size).toBeGreaterThanOrEqual(43.5);
        expect(measured.tapsLand, size).toBe(true);
        expect(measured.separate, size).toBe(true);
        expect(measured.spaceBelow, size).toBeGreaterThan(0);
        if (recordingLine) {
          const below = await change.evaluate((button) => button.getBoundingClientRect().top);
          // Layout may round by a fraction of a pixel.
          expect(below - measured.bottom, size).toBeGreaterThanOrEqual(-0.5);
        }
      }
    });
  }
});

test.describe("Home league actions", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("Start a League is the first league action", async ({ page }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("league-play-teaser")).toBeVisible();
    const start = page.getByTestId("home-browse-leagues-button");
    await expect(start).toHaveAccessibleName("Start a League");
    await expect(start).toBeEnabled();
    await start.focus();
    await page.keyboard.press("Tab");
    await expect(page.getByTestId("home-new-game-button")).toBeFocused();
  });

  test("League teaser contains a Start a League button that navigates to /leagues", async ({
    page,
  }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    const browseBtn = page.getByTestId("home-browse-leagues-button");
    await expect(browseBtn).toBeVisible();
    await browseBtn.click();
    await expect(page).toHaveURL(/\/leagues/);
  });

  test("Home page idle league teaser does not show Continue Season CTA", async ({ page }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("home-browse-leagues-button")).toBeVisible();
    await expect(page.getByTestId("home-continue-season-button")).toHaveCount(0);
  });

  test("League teaser outer element is not an anchor tag", async ({ page }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    const teaser = page.getByTestId("league-play-teaser");
    await expect(teaser).toBeVisible();
    // The teaser box is a styled div container, not an anchor
    const tagName = await teaser.evaluate((el) => el.tagName.toLowerCase());
    expect(["div", "section", "aside"]).toContain(tagName);
  });
});
