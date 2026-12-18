/**
 * Manager Substitution — E2E tests for in-game roster substitutions.
 *
 * Covers:
 * 1. Substitution button appears in manager mode when a game is in progress
 * 2. Clicking the button opens the substitution panel
 * 3. Substitution panel shows batter and pitcher sections
 * 4. Panel can be closed without making a change
 */
import { expect, type Locator, test } from "@playwright/test";

import {
  loadFixture,
  pauseGame,
  resetAppState,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

async function expectTouchTarget(control: Locator) {
  const box = (await control.boundingBox())!;
  expect(Math.min(box.width, box.height), String(control)).toBeGreaterThanOrEqual(44);
}

test.describe("Manager Substitution Panel", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test(
    "a manager can select a hitter and inspect substitutions after rotation",
    { tag: "@mobile-only" },
    async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 568 });
      await loadFixture(
        page,
        "pending-decision-pinch-hitter.json",
        "pending-decision-pinch-hitter-teams.json",
      );
      const decision = page.getByTestId("manager-decision-panel");
      const hitter = decision.getByRole("combobox", { name: "Select pinch hitter" });
      await expect(hitter).toBeVisible();
      await expectTouchTarget(hitter);
      for (const button of await decision.getByRole("button").all())
        await expectTouchTarget(button);
      await hitter.selectOption({ index: 1 });
      await decision.getByRole("button", { name: "Send up pinch hitter" }).tap();
      await expect(hitter).toBeHidden();
      await pauseGame(page);
      for (const name of ["Team", "Strategy"]) {
        await expectTouchTarget(page.getByRole("combobox", { name, exact: true }));
      }
      const toggle = page.getByRole("button", { name: "Substitution", exact: true });
      await expectTouchTarget(toggle);
      await toggle.tap();
      const panel = page.getByTestId("substitution-panel");
      await expect(panel.getByRole("combobox", { name: "Player to replace" })).toBeVisible();
      for (const [width, height] of [
        [320, 568],
        [568, 320],
      ]) {
        await page.setViewportSize({ width, height });
        for (const control of await panel.locator("button, select").all())
          await expectTouchTarget(control);
        expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(
          1,
        );
      }
      await panel.getByRole("button", { name: "Close substitution panel" }).tap();
      await expect(panel).toBeHidden();
    },
  );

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
});
