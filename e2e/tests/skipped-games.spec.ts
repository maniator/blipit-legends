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
