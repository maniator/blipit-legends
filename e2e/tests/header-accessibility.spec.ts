import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import {
  createMixedManagedSeason,
  disableAnimations,
  loadFixture,
  resetAppState,
  waitForNewGameDialog,
} from "../utils/helpers";

const AXE = readFileSync(createRequire(__filename).resolve("axe-core/axe.min.js"), "utf8");

async function audit(page: Page, screen: string) {
  await page.evaluate(AXE);
  const issues = await page.evaluate(async () => {
    await document.fonts.ready;
    const { violations } = await (window as unknown as { axe: typeof import("axe-core") }).axe.run(
      document,
      { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    );
    return violations.map(({ id, nodes }) => [
      id,
      ...nodes.map((node) => [node.html, node.failureSummary]),
    ]);
  });
  expect.soft(issues, screen).toEqual([]);
}

test.describe("Accessible global navigation", { tag: "@desktop-only" }, () => {
  for (const width of [390, 1440]) {
    test(`new player at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await resetAppState(page);
      await disableAnimations(page);
      await expect(page.getByTestId("home-browse-leagues-button")).toBeEnabled();
      await audit(page, "first home");
      if (width === 390) {
        await page.getByTestId("header-more").click();
        await audit(page, "More");
      }
      await page.getByTestId("header-settings").click();
      await audit(page, "Settings");
      await page.keyboard.press("Escape");
      await page.getByTestId("header-leagues").click();
      const start = page.getByTestId("hub-start-season");
      await expect(start).toBeVisible();
      await audit(page, "empty leagues");
      await start.click();
      const next = page.getByTestId("wizard-next-button");
      await expect(next).toBeVisible();
      await page.getByRole("radio", { name: "16 teams" }).check();
      for (const name of ["Format", "Teams", "Seed", "Divisions", "Review"]) {
        if (name === "Seed") await page.getByTestId("master-seed-input").fill("pennant");
        if (name === "Divisions") {
          const teams = page.getByRole("dialog").locator("button[aria-pressed]");
          await expect(teams).toHaveCount(16);
          for (const team of await teams.all()) {
            await expect(team).toBeInViewport({ ratio: 1 });
            expect((await team.boundingBox())!.height).toBeGreaterThanOrEqual(44);
          }
          await expect(next).toBeInViewport({ ratio: 1 });
        }
        await audit(page, name);
        if (name !== "Review") await next.click();
      }
      await page.keyboard.press("Escape");
      await expect(start).toBeVisible();
      await page.getByTestId("header-home").click();
      await page.getByTestId("home-load-saves-button").click();
      await expect(page.getByTestId("saves-page-empty")).toBeVisible();
      await audit(page, "empty saves");
      await page.getByTestId("header-home").click();
      await waitForNewGameDialog(page);
      await audit(page, "empty exhibition");
      await page.getByTestId("header-teams").click();
      await expect(page.getByText("No custom teams yet", { exact: true })).toBeVisible();
      await audit(page, "empty teams");
      await page.goto("/help/");
      await expect(page.getByRole("button", { name: "Search" })).toBeEnabled();
      await audit(page, "help search");
    });
    test(`Classic at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await loadFixture(page, "sample-save.json");
      await page.getByTestId("pause-play-button").click();
      await audit(page, "Classic");
    });
    test(`returning player at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
      await resetAppState(page);
      await disableAnimations(page);
      await createMixedManagedSeason(page, { name: "Harbor Summer" });
      const schedule = page.getByTestId("season-nav-schedule");
      await expect(schedule).toBeInViewport({ ratio: 1 });
      await audit(page, "season home");
      await schedule.click();
      await expect(page.getByRole("button", { name: "Today" })).toBeVisible();
      await audit(page, "today's schedule");
      await page.getByRole("button", { name: "Tomorrow" }).click();
      await expect(page.getByRole("heading", { name: "Day 2", exact: true })).toBeVisible();
      await page.getByRole("button", { name: "Back to season" }).click();
      await page.getByTitle("View team").first().click();
      await page.getByRole("list", { name: "Starting lineup" }).getByRole("link").first().click();
      await expect(page.getByTestId("season-player")).toBeVisible();
      await audit(page, "league player card");
      await page.getByTestId("header-teams").click();
      await expect(page.getByTestId("custom-team-list")).toBeVisible();
      await audit(page, "team list");
      await page.getByTestId("header-home").click();
      await expect(page.getByTestId("home-continue-season-button")).toBeVisible();
      await audit(page, "returning home");
      await waitForNewGameDialog(page);
      await expect(page.getByTestId("new-game-custom-away-team-select")).not.toHaveValue("");
      await audit(page, "exhibition matchup");
      const away = page.getByTestId("new-game-custom-away-team-select");
      const home = page.getByTestId("new-game-custom-home-team-select");
      const a = await away.inputValue(),
        h = await home.inputValue();
      await page.locator('input[name="managed"][value="0"]').check();
      await page.getByRole("button", { name: "Swap home and away" }).click();
      await expect(away).toHaveValue(h);
      await expect(home).toHaveValue(a);
      await expect(page.locator('input[name="managed"][value="1"]')).toBeChecked();
      await audit(page, "managed exhibition");
    });
  }
});
