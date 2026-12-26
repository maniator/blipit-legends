import { expect, test } from "@playwright/test";

import { createMixedManagedSeason, resetAppState } from "../utils/helpers";

/** Skipped league games are really played, so their players have stats. */
test("players of skipped league games get career stats", { tag: "@league" }, async ({ page }) => {
  await resetAppState(page);
  await createMixedManagedSeason(page);
  await page.getByTestId("simulate-day-button").click();
  await page.getByTestId("auto-sim-next-game-button").click();
  // Day 1 is over once the next game is offered.
  await expect(page.getByText("Day 2 / 14")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("auto-sim-next-game-button")).toBeEnabled({ timeout: 30_000 });

  await page.goto("/stats");
  await expect(page.getByTestId("career-stats-page")).toBeVisible({ timeout: 15_000 });
  const rows = page.locator("table tbody tr");
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(9);
  await page.getByTestId("career-stats-pitching-tab").click();
  await expect.poll(() => rows.count()).toBeGreaterThanOrEqual(1);
});

test("the schedule simulates one game at a time", { tag: "@league" }, async ({ page }) => {
  await resetAppState(page);
  await createMixedManagedSeason(page);
  await page.getByTestId("season-nav-schedule").click();
  const buttons = page.locator('[data-testid^="simulate-game-"]');
  // The day's four games, the managed team's included.
  await expect(buttons).toHaveCount(4);
  await expect(page.locator('[data-testid^="play-game-"]')).toHaveCount(1);

  const scores = page.getByRole("link", { name: /Open the box score/ });
  for (const played of [1, 2, 3]) {
    await buttons.first().click();
    await expect(scores).toHaveCount(played, { timeout: 30_000 });
    await expect(buttons).toHaveCount(4 - played);
    await expect(scores.and(page.locator(":focus"))).toHaveCount(1);
  }

  // Full schedule keeps the last result in view alongside the next day's games.
  await page.getByRole("combobox", { name: "Schedule day" }).selectOption("all");
  await buttons.first().click();
  await expect(scores).toHaveCount(4, { timeout: 30_000 });
  await expect(buttons).toHaveCount(4);
  await expect(buttons.first()).toBeEnabled();
  const day = (name: string) => page.locator("section", { hasText: name });
  await expect(day("Day 2").locator(buttons)).toHaveCount(4);

  // Also when the page closes between the last score and the new day.
  for (const played of [5, 6, 7, 8]) {
    await buttons.first().click();
    await expect(scores).toHaveCount(played, { timeout: 30_000 });
  }
  await page.reload();
  await expect(day("Day 3").locator(buttons)).toHaveCount(4);
});
