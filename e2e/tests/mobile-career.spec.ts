import { expect, test } from "@playwright/test";

import { importHistoryFixture, loadFixture, pauseGame } from "../utils/helpers";

test.describe("Mobile career stats", { tag: "@mobile-only" }, () => {
  test("keeps player names visible when navigating a wide stats table", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loadFixture(page, "sample-save.json");
    await pauseGame(page);
    await importHistoryFixture(page, "career-stats-history.json");
    await page.goto("/stats");
    const team = page.getByTestId("career-stats-team-select");
    await team.selectOption("e2e_home_team");
    const area = page.getByRole("region", { name: "Team batting statistics" });
    const player = area.getByRole("button", { name: "J. Slugger", exact: true });
    await expect(player).toBeVisible();
    const batting = page.getByTestId("career-stats-batting-tab");
    await expect(batting).toHaveAttribute("aria-pressed", "true");
    const last = area.getByRole("columnheader").last();
    for (const control of [team, batting, player, last]) {
      const box = (await control.boundingBox())!;
      expect(box.height, String(control)).toBeGreaterThanOrEqual(44);
      expect(box.width, String(control)).toBeGreaterThanOrEqual(44);
    }
    await area.scrollIntoViewIfNeeded();
    await area.focus();
    await expect(area).toBeFocused();
    await area.evaluate((el) => (el.scrollLeft = el.scrollWidth));
    await expect(last).toBeInViewport();
    await expect(player).toBeInViewport();
    await last.press("Enter");
    await expect(last).toHaveAttribute("aria-sort", /ascending|descending/);
    await player.tap();
    await expect(page.getByTestId("player-career-page")).toBeVisible();
    await page.setViewportSize({ width: 568, height: 320 });
    const log = page.getByRole("region", { name: "Batting game log" });
    await log.focus();
    await expect(log).toBeFocused();
    await page.getByRole("button", { name: "Go back" }).tap();
    const pitching = page.getByTestId("career-stats-pitching-tab");
    await pitching.tap();
    await expect(pitching).toHaveAttribute("aria-pressed", "true");
    const pitchers = page.getByRole("region", { name: "Team pitching statistics" });
    await expect(pitchers).toBeVisible();
    await page.setViewportSize({ width: 320, height: 568 });
    const name = pitchers.getByRole("columnheader").first();
    expect((await name.boundingBox())!.width).toBeGreaterThanOrEqual(100);
  });
});
