/**
 * Manager Substitution — E2E tests for in-game roster substitutions.
 *
 * Covers:
 * 1. Substitution button appears in manager mode when a game is in progress
 * 2. Clicking the button opens the substitution panel
 * 3. Substitution panel shows batter and pitcher sections
 * 4. Panel can be closed without making a change
 * 5. A pinch runner takes over the base, the lineup slot and nothing else
 */
import { expect, test } from "@playwright/test";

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
});
