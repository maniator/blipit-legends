import { expect, test } from "@playwright/test";

import { loadFixture, pauseGame } from "../utils/helpers";

test.describe("Mobile game stats", { tag: "@mobile-only" }, () => {
  test("team, batting, and log controls stay operable after rotation", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loadFixture(page, "pr-regression-inning8-save.json", "pr-regression-teams.json");
    await pauseGame(page);
    const panel = page.getByTestId("log-panel");
    for (const id of [
      "team-tab-home",
      "team-tab-away",
      "stats-mode-game",
      "stats-mode-career",
      "batter-row-1",
    ]) {
      const control = panel.getByTestId(id);
      expect((await control.boundingBox())!.height, id).toBeGreaterThanOrEqual(44);
    }
    await panel.getByTestId("team-tab-away").tap();
    await panel.getByTestId("team-tab-away").press("ArrowRight");
    await expect(panel.getByTestId("team-tab-home")).toBeFocused();
    await expect(panel.getByTestId("team-tab-home")).toHaveAttribute("aria-selected", "true");
    const collapse = panel.getByRole("button", { name: "Collapse batting stats" });
    await collapse.tap();
    await expect(panel.getByTestId("batting-stats-table")).toBeHidden();
    await panel.getByTestId("stats-mode-career").tap();
    await panel.getByTestId("batter-row-1").tap();
    await page.setViewportSize({ width: 568, height: 320 });
    await panel.getByRole("button", { name: "Clear player selection" }).tap();
    for (const name of ["Collapse hit log", "Expand play-by-play"]) {
      const button = panel.getByRole("button", { name });
      expect((await button.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
      await button.tap();
    }
    await expect(page.getByTestId("play-by-play-log")).toBeVisible();
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
});
