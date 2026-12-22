import { expect, test } from "@playwright/test";

import {
  advanceWizardStep,
  createAutogenSeason,
  createMixedManagedSeason,
  importTeamsFixture,
  resetAppState,
} from "../utils/helpers";

// ---------------------------------------------------------------------------
// P0-1: watch-mode launches must not expose manager controls
// ---------------------------------------------------------------------------

test.describe("League QA — watch-mode spectator gating", () => {
  // No beforeEach reset here — createAutogenSeason already calls resetAppState internally.

  test(
    "watch launches are spectator-only with no manager controls",
    { tag: "@league" },
    async ({ page }) => {
      await createAutogenSeason(page);

      await page.getByTestId("season-nav-schedule").click();
      await expect(page.getByTestId("season-schedule")).toBeVisible({ timeout: 15_000 });

      const watchButton = page.locator("[data-testid^='watch-game-']").first();
      await expect(watchButton).toBeVisible({ timeout: 15_000 });
      await watchButton.click();

      await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
      // Spectator sessions must never show the manager-mode toggle.
      await expect(page.getByTestId("manager-mode-toggle")).not.toBeVisible();
    },
  );
});

// ---------------------------------------------------------------------------
// P0-3/P0-4: mixed-mode wizard must enforce explicit managed-team selection
// ---------------------------------------------------------------------------

test.describe("League QA — mixed-mode wizard validation", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test(
    "mixed-mode review step requires explicit managed-team selection before create",
    { tag: "@league" },
    async ({ page }) => {
      await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
      await page.goto("/leagues/new");
      await expect(page).toHaveURL(/\/leagues\/new/, { timeout: 15_000 });

      // Wait for wizard to finish loading.
      await expect(page.getByTestId("wizard-next-button")).toBeEnabled({ timeout: 15_000 });

      // Advance to step 2 (Team Setup) — use the shared deterministic helper.
      await advanceWizardStep(page);

      // Switch to Mixed mode and pick one team.
      const mixedRadio = page.locator('input[type="radio"][name="teamMode"][value="mixed"]');
      if ((await mixedRadio.count()) > 0) {
        await mixedRadio.check();
      } else {
        await page.getByRole("radio", { name: /mixed/i }).check();
      }
      await page.locator('input[type="checkbox"]').first().check();

      // Seed and Review are left.
      for (let step = 2; step <= 3; step++) {
        await advanceWizardStep(page);
      }

      // Step 6 (review): managed-team list must be visible, Create must be disabled.
      await expect(page.getByTestId("managed-team-options")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId("create-season-button")).toBeDisabled();
      await expect(page.getByText("Choose the team you will manage, or just watch.")).toBeVisible();
    },
  );
});

// ---------------------------------------------------------------------------
// Managing a team when every team is generated
// ---------------------------------------------------------------------------

test.describe("League QA — managing a generated team", () => {
  test("can be chosen in the setup", { tag: "@league" }, async ({ page }) => {
    await createAutogenSeason(page, { manage: true });
    await expect(page.getByTestId("managed-team")).toContainText("Your team:");
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("play-next-game-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 30_000 });
  });

  test("is not played for you by another tab", { tag: "@league" }, async ({ page }) => {
    await createAutogenSeason(page);
    const otherTab = await page.context().newPage();
    await otherTab.goto(page.url());
    await expect(otherTab.getByTestId("simulate-day-button")).toBeVisible({ timeout: 15_000 });

    await page.getByTestId("pick-team-select").selectOption({ index: 1 });
    await page.getByTestId("pick-team-button").click();
    await expect(page.getByTestId("managed-team")).toBeVisible();

    await otherTab.getByTestId("simulate-day-button").click();
    await expect(otherTab.getByRole("alert")).toContainText("changed in another tab");
    await otherTab.reload();
    await expect(otherTab.getByTestId("managed-team")).toBeVisible({ timeout: 15_000 });
    await expect(otherTab.getByText("Day 1 / 14")).toBeVisible();
  });

  test("can be chosen after a day of watching", { tag: "@league" }, async ({ page }) => {
    await createAutogenSeason(page);
    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByText("Day 2 / 14")).toBeVisible({ timeout: 60_000 });

    await page.getByTestId("pick-team-select").selectOption({ index: 1 });
    await page.getByTestId("pick-team-button").click();
    await expect(page.getByTestId("managed-team")).toBeFocused();
    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByTestId("play-next-game-button")).toBeVisible({ timeout: 60_000 });

    await page.reload();
    await expect(page.getByTestId("managed-team")).toBeVisible({ timeout: 15_000 });
  });
});

// ---------------------------------------------------------------------------
// P0-2: managed-team auto-sim action on next-game-ready branch
// ---------------------------------------------------------------------------

test.describe("League QA — managed auto-sim CTA", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test(
    "managed-team next-game-ready branch exposes auto-simulate action",
    { tag: "@league" },
    async ({ page }) => {
      await createMixedManagedSeason(page);

      await page.getByTestId("simulate-day-button").click();
      await expect(page.getByTestId("next-game-ready-msg")).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("auto-sim-next-game-button")).toBeVisible({ timeout: 10_000 });

      await page.getByTestId("auto-sim-next-game-button").click();
      await expect(page.getByTestId("season-home")).toBeVisible({ timeout: 20_000 });
    },
  );
});

// ---------------------------------------------------------------------------
// Playing many days in one go
// ---------------------------------------------------------------------------

test.describe("League QA — playing ahead", () => {
  test(
    "a season can be stopped partway and then played to its champion",
    { tag: "@league" },
    async ({ page }) => {
      test.setTimeout(180_000);
      await createAutogenSeason(page);
      page.on("dialog", (dialog) => void dialog.accept());

      await page.getByTestId("play-to-end-button").click();
      const progress = page.getByTestId("skip-ahead-progress");
      await expect(progress).toContainText(/Played [1-9]\d* of 56 games/, { timeout: 30_000 });
      await page.getByTestId("skip-ahead-stop-button").click();

      const message = page.getByText(/^Stopped after \d+ games?\.$/);
      await expect(message).toBeVisible({ timeout: 15_000 });
      const played = Number((await message.textContent())?.match(/\d+/)?.[0]);
      expect(played).toBeLessThan(56);

      // What was played is still there after a reload.
      await page.reload();
      await page.getByTestId("play-to-end-button").click();
      await expect(progress).toContainText(`of ${56 - played} games`, { timeout: 30_000 });

      // It takes the focus, so that a phone scrolls up to it.
      await expect(page.getByTestId("champion-card")).toBeFocused({ timeout: 120_000 });
      await expect(page.getByTestId("champion-card")).toBeInViewport();
      await expect(progress).toBeHidden();
    },
  );
});

// ---------------------------------------------------------------------------
// Abandoning the active season from the leagues page
// ---------------------------------------------------------------------------

test.describe("League QA — abandon season", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("the leagues page can abandon the active season", { tag: "@league" }, async ({ page }) => {
    await createMixedManagedSeason(page);
    await page.goto("/leagues");

    await page.getByTestId("abandon-season-button").click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page.getByTestId("confirm-abandon-season").click();

    await expect(page.getByTestId("hub-start-new-season")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("hub-view-champion")).toContainText("View last season");
    await page.getByTestId("hub-start-new-season").click();
    await expect(page.getByRole("button", { name: /next →/i })).toBeVisible({ timeout: 15_000 });
  });

  test(
    "a season can be abandoned after it was played on in another tab",
    {
      tag: "@league",
    },
    async ({ page }) => {
      await createMixedManagedSeason(page);
      const otherTab = await page.context().newPage();
      await otherTab.goto("/leagues");
      await expect(otherTab.getByTestId("abandon-season-button")).toBeVisible({ timeout: 15_000 });
      await page.getByTestId("simulate-day-button").click();
      await page.getByTestId("auto-sim-next-game-button").click();
      await expect(page.getByText("Day 2 / 14")).toBeVisible({ timeout: 30_000 });

      await otherTab.getByTestId("abandon-season-button").click();
      await otherTab.getByTestId("confirm-abandon-season").click();

      await expect(otherTab.getByTestId("hub-start-new-season")).toBeVisible({ timeout: 10_000 });
      await otherTab.reload();
      await expect(otherTab.getByTestId("hub-start-new-season")).toBeVisible({ timeout: 15_000 });
    },
  );
});
