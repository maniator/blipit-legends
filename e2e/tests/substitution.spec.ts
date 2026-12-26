/**
 * Manager Substitution — E2E tests for in-game roster substitutions.
 *
 * Covers:
 * 1. Substitution button appears in manager mode when a game is in progress
 * 2. Clicking the button opens the substitution panel
 * 3. Substitution panel shows batter and pitcher sections
 * 4. Panel can be closed without making a change
 * 5. A pinch runner takes over the base, the lineup slot and nothing else
 * 6. On every screen size all controls can be reached while a decision waits, and then the stats
 */
import { expect, type Locator, test } from "@playwright/test";

import {
  loadFixture,
  resetAppState,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

test.describe("Manager Substitution Panel", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("substitution button is visible when manager mode is active during a game", async ({
    page,
  }) => {
    await startGameViaPlayBall(page, { seed: "sub1", managedTeam: "0" });
    await waitForLogLines(page, 2);
    await expect(page.getByRole("button", { name: /substitution/i })).toBeVisible({
      timeout: 10_000,
    });
  });

  test("clicking substitution button opens the substitution panel", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "sub2", managedTeam: "0" });
    await waitForLogLines(page, 2);
    const subBtn = page.getByRole("button", { name: /substitution/i });
    await expect(subBtn).toBeVisible({ timeout: 10_000 });
    await subBtn.click();
    await expect(page.getByTestId("substitution-panel")).toBeVisible({ timeout: 5_000 });
  });

  test("substitution panel shows Batter Substitution and Pitching Change sections", async ({
    page,
  }) => {
    await startGameViaPlayBall(page, { seed: "sub3", managedTeam: "0" });
    await waitForLogLines(page, 2);
    const subBtn = page.getByRole("button", { name: /substitution/i });
    await expect(subBtn).toBeVisible({ timeout: 10_000 });
    await subBtn.click();
    const panel = page.getByTestId("substitution-panel");
    await expect(panel).toBeVisible({ timeout: 5_000 });
    await expect(panel.getByText(/Batter Substitution/i)).toBeVisible();
    await expect(panel.getByText(/Pitching Change/i)).toBeVisible();
  });

  test("substitution panel can be closed with the close button", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "sub4", managedTeam: "0" });
    await waitForLogLines(page, 2);
    const subBtn = page.getByRole("button", { name: /substitution/i });
    await expect(subBtn).toBeVisible({ timeout: 10_000 });
    await subBtn.click();
    const panel = page.getByTestId("substitution-panel");
    await expect(panel).toBeVisible({ timeout: 5_000 });
    await panel.getByRole("button", { name: /close/i }).click();
    await expect(panel).not.toBeVisible({ timeout: 3_000 });
  });

  test("a pinch runner takes over the base and the lineup slot", async ({ page }) => {
    // The save waits on a pinch-hitter decision with A. Torres on second.
    await loadFixture(
      page,
      "pending-decision-pinch-hitter.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    await expect(page.getByTestId("manager-decision-panel")).toBeVisible({ timeout: 15_000 });
    const button = page.getByRole("button", { name: /^substitution$/i });
    await button.click();
    const runner = page.getByLabel("Runner to replace");
    await expect(runner.locator("option")).toHaveText([/2nd: A\. Torres/]);
    await page.getByLabel("Bench player to run").selectOption({ label: "K. Patel (DH), speed 0" });
    await page.getByRole("button", { name: "Send In to Run" }).click();

    // The hitter's decision is still open, without the player who was just used.
    const candidates = page.getByLabel("Select pinch hitter").locator("option");
    await expect(candidates).toHaveText([/J\. Lee/]);
    await button.click();
    await expect(runner.locator("option")).toHaveText([/2nd: K\. Patel/]);
    await expect(
      page.getByLabel("Bench player to run").locator("option", { hasText: "A. Torres" }),
    ).toHaveCount(0);
  });

  test("controls and stats can be reached on phones, tablets and low windows", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await loadFixture(
      page,
      "pending-decision-pinch-hitter.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 15_000 });
    // Or its ten seconds run out before a slow machine has tried every size.
    await page.getByTestId("pause-play-button").click();
    await page.getByRole("button", { name: /^substitution$/i }).click();
    const panel = page.getByTestId("substitution-panel");
    const stats = page.getByTestId("log-panel");
    const scoreboard = page.getByTestId("scoreboard");

    // Playwright's own scrolling also moves containers that a finger can't, so scroll only the
    // page, and check that nothing covers the control then.
    const canReach = (control: Locator) =>
      control.evaluate((el) => {
        const main = document.querySelector("main")!;
        if (getComputedStyle(main).overflowY === "auto") {
          main.scrollTop = 0;
          // Scroll to the top of the playing area, below the persistent header.
          main.scrollTop += el.getBoundingClientRect().top - main.getBoundingClientRect().top - 8;
        }
        const { x, y, width, height } = el.getBoundingClientRect();
        const top = document.elementFromPoint(x + width / 2, y + height / 2);
        return el === top || el.contains(top);
      });

    for (const [width, height] of [
      [390, 664],
      [375, 553],
      [320, 568],
      [390, 844],
      [640, 360],
      [852, 393],
      [915, 412],
      [932, 430],
      [1000, 600],
      [1000, 700],
      [769, 761],
      [1023, 768],
      [820, 1180],
    ]) {
      await page.setViewportSize({ width, height });
      const cut = await scoreboard.evaluate((el) => el.scrollHeight - el.clientHeight);
      expect(cut, `scoreboard at ${width}x${height}`).toBeLessThanOrEqual(1);
      if (width > 768) {
        const shown = await stats.evaluate((el) => el.clientHeight);
        expect(shown, `height of the stats at ${width}x${height}`).toBeGreaterThan(200);
      }
      for (const control of await panel.or(decision).locator("select, button").all()) {
        const name = (await control.getAttribute("aria-label")) ?? (await control.textContent());
        expect(await canReach(control), `${name} at ${width}x${height}`).toBe(true);
      }
    }

    // On low windows nothing of the stats is cut off: the page scrolls to them instead.
    await decision.getByRole("button", { name: "Skip" }).click();
    await expect(decision).toBeHidden();
    for (const [width, height] of [
      [780, 360],
      [915, 412],
      [1000, 600],
      [1000, 700],
    ]) {
      await page.setViewportSize({ width, height });
      const hidden = await stats.evaluate((el) => el.scrollHeight - el.clientHeight);
      expect(hidden, `stats at ${width}x${height}`).toBeLessThanOrEqual(1);
      const last = stats.getByRole("button", { name: "Show every pitch" });
      expect(await canReach(last), `play-by-play at ${width}x${height}`).toBe(true);
    }
  });
});
