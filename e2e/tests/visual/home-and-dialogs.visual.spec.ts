import { expect, test } from "@playwright/test";

import {
  createMixedManagedSeason,
  disableAnimations,
  resetAppState,
  startGameViaPlayBall,
  waitForNewGameDialog,
} from "../../utils/helpers";

/**
 * Visual regression snapshots — run across all 6 non-determinism viewport projects
 * (desktop, tablet, iphone-15-pro-max, iphone-15, pixel-7, pixel-5).
 * Captures home screen, dialog/modal screens, and the new route pages
 * (/help, /saves, /teams/new).
 */
test.describe("Visual", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await disableAnimations(page);
  });

  test("Home screen screenshot", async ({ page }) => {
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId("home-browse-leagues-button")).toBeEnabled();
    await page.getByTestId("home-art").evaluate((image: HTMLImageElement) => image.decode());
    // Release numbers change on every build. Keep the space without a bright mask.
    await page.getByTestId("home-version").evaluate((link) => {
      link.style.visibility = "hidden";
    });
    await expect(page).toHaveScreenshot("home-screen.png", {
      fullPage: true,
      maxDiffPixelRatio: 0.05,
    });
  });

  test("Exhibition Setup page screenshot", async ({ page }) => {
    await waitForNewGameDialog(page);
    await page.getByTestId("seed-input").fill("pennant");
    await page.getByTestId("seed-input").blur();
    await expect(page).toHaveScreenshot("new-game-dialog.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  /**
   * How to Play modal — default state.
   *
   * Starts a game to reach the /game route where the "How to Play" button
   * lives in the header. It opens on the topic list.
   */
  test("How to Play modal default state screenshot", async ({ page }) => {
    // Start a game so we're on /game where the How to Play button is available.
    await startGameViaPlayBall(page, { seed: "howtoplay1" });
    await page.getByRole("button", { name: /how to play/i }).click();
    const help = page.frameLocator('[data-testid="instructions-frame"]');
    await expect(help.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByTestId("instructions-modal")).toHaveScreenshot(
      "instructions-modal-default.png",
      // WebKit in CI is slow to capture a page inside a frame.
      { maxDiffPixelRatio: 0.05, timeout: 20_000 },
    );
  });
});

// ─── Help page (/help) ─────────────────────────────────────────────────────
/**
 * Help page — reachable via "How to Play" link on Home.
 * One baseline of the topic list and one of a topic page, on desktop and on a phone.
 */
test.describe("Visual — Help page", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await disableAnimations(page);
  });

  test("help page screenshot (desktop)", { tag: "@desktop-only" }, async ({ page }) => {
    await page.getByTestId("home-help-button").click();
    await expect(page).toHaveURL(/\/help\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await expect(page).toHaveScreenshot("help-page.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  /**
   * iphone-15 representative: confirms the help page is readable and
   * the Home link is not obscured on narrow viewports.
   */
  test("help page screenshot (iphone-15)", { tag: "@iphone-15-only" }, async ({ page }) => {
    await page.getByTestId("home-help-button").click();
    await expect(page).toHaveURL(/\/help\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await expect(page).toHaveScreenshot("help-page-mobile.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  /** A topic page with the topic list beside it, a drawing and a table. */
  test("help topic screenshot (desktop)", { tag: "@desktop-only" }, async ({ page }) => {
    await page.goto("/help/game-screen/");
    await expect(page).toHaveScreenshot("help-topic.png", {
      maxDiffPixelRatio: 0.05,
    });
  });

  /** On a phone, three-column tables turn into one block per row. */
  test("help topic screenshot (iphone-15)", { tag: "@iphone-15-only" }, async ({ page }) => {
    await page.goto("/help/manager-mode/#pick-a-strategy");
    await expect(page.getByRole("heading", { name: "Pick a strategy" })).toBeInViewport({
      timeout: 10_000,
    });
    await expect(page).toHaveScreenshot("help-topic-mobile.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});

// ─── Saves page (/saves) ──────────────────────────────────────────────────
/**
 * Saves page — reachable via "Load Saved Game" on Home.
 * Captures the empty-state and the back-button layout.
 * Desktop-only: one baseline is sufficient for a simple list page.
 */
test.describe("Visual — Saves page", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await disableAnimations(page);
  });

  test(
    "saves page empty state screenshot (desktop)",
    { tag: "@desktop-only" },
    async ({ page }) => {
      await page.getByTestId("home-load-saves-button").click();
      await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
      // Wait for loading indicator to clear
      await expect(page.getByText("Loading saves…")).not.toBeVisible({ timeout: 5_000 });

      await expect(page).toHaveScreenshot("saves-page-empty.png", {
        maxDiffPixelRatio: 0.05,
      });
    },
  );

  /**
   * iphone-15 representative: confirms the page header and back button
   * fit without overflow on narrow viewports.
   */
  test(
    "saves page empty state screenshot (iphone-15)",
    { tag: "@iphone-15-only" },
    async ({ page }) => {
      await page.getByTestId("home-load-saves-button").click();
      await expect(page.getByTestId("saves-page")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText("Loading saves…")).not.toBeVisible({ timeout: 5_000 });

      await expect(page).toHaveScreenshot("saves-page-empty-mobile.png", {
        maxDiffPixelRatio: 0.05,
      });
    },
  );
});

// When there is one active league, its progress and name appear in the primary action.
test.describe("Visual — Returning to a league", { tag: "@desktop-only" }, () => {
  test("home keeps a long league name and its progress in view", async ({ page }) => {
    await resetAppState(page);
    const name = "IntercontinentalCoastChampionshipLeague";
    await createMixedManagedSeason(page, { name });
    await page.getByTestId("header-home").click();
    await disableAnimations(page);
    await expect(page.getByTestId("home-continue-season-button")).toHaveAccessibleName(
      new RegExp(name),
    );
    await expect(page.getByTestId("home-continue-season-button")).toContainText("Day 1 / 14");
    await expect(page.getByTestId("home-league-row")).toHaveCount(0);
    // Release numbers change on every build. Keep the space without a bright mask.
    await page.getByTestId("home-version").evaluate((link) => {
      link.style.visibility = "hidden";
    });
    await expect(page).toHaveScreenshot("home-league-teaser.png", {
      fullPage: true,
      maxDiffPixelRatio: 0.05,
    });
    await page.setViewportSize({ width: 320, height: 568 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await page.getByTestId("home-continue-season-button").click();
    await expect(page.getByTestId("season-home")).toContainText(name);
    await expect(page.getByTestId("header-leagues")).toHaveAttribute("aria-current", "page");
  });
});

// ─── New Game — seed auto-regenerated ────────────────────────────────────────
/**
 * Desktop-only snapshot of the New Game setup page with the seed field
 * pre-populated by the auto-generation on mount.  The seed value itself is
 * checked before replacing it with a stable value for the screenshot.
 */
test.describe("Visual — New Game seed auto-generated", { tag: "@desktop-only" }, () => {
  test("New Game page with auto-generated seed (desktop)", async ({ page }) => {
    await resetAppState(page);
    await disableAnimations(page);
    await waitForNewGameDialog(page);
    // Verify seed is populated before snapshotting
    const seedInput = page.getByTestId("seed-input");
    await expect(seedInput).not.toHaveValue("");
    await seedInput.fill("pennant");
    await seedInput.blur();
    await expect(page).toHaveScreenshot("new-game-seed-autogenerated.png", {
      maxDiffPixelRatio: 0.05,
    });
  });
});
