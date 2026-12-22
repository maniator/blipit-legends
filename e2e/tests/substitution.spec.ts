/**
 * Manager Substitution — E2E tests for in-game roster substitutions.
 *
 * Covers:
 * 1. Substitution button appears in manager mode when a game is in progress
 * 2. Clicking the button opens the substitution panel
 * 3. Substitution panel shows batter and pitcher sections
 * 4. Panel can be closed without making a change
 * 5. A pinch runner takes over the base, the lineup slot and nothing else
 * 6. On short phones every control can be reached, also while a decision waits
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

  test("every control can be reached on short phones while a decision waits", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 664 });
    await loadFixture(
      page,
      "pending-decision-pinch-hitter.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /^substitution$/i }).click();
    const panel = page.getByTestId("substitution-panel");

    // Playwright's own scrolling also moves containers that a finger can't, so check what a
    // person can reach by scrolling the page, or the panel, above the strip that covers it.
    const isOnTop = (control: Locator) =>
      control.evaluate((el) => {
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
    ]) {
      await page.setViewportSize({ width, height });
      const size = `${width}x${height}`;
      for (const button of await decision.getByRole("button").all()) {
        await button.evaluate((el) => {
          const main = document.querySelector("main")!;
          if (getComputedStyle(main).overflowY !== "auto") return;
          main.scrollTop += el.getBoundingClientRect().top - window.innerHeight / 3;
        });
        expect(await isOnTop(button), `${await button.textContent()} at ${size}`).toBe(true);
      }
      for (const control of await panel.locator("select, button").all()) {
        const name = (await control.getAttribute("aria-label")) ?? (await control.textContent());
        await panel.evaluate(
          (el, y) => {
            el.scrollTop += y - el.getBoundingClientRect().top - el.clientHeight / 2;
          },
          (await control.boundingBox())!.y,
        );
        expect(await isOnTop(control), `${name} at ${size}`).toBe(true);
      }
    }
  });

  test("every control can be reached by scrolling the page on phones held sideways", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 852, height: 393 });
    await loadFixture(
      page,
      "pending-decision-pinch-hitter.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: /^substitution$/i }).click();
    const panel = page.getByTestId("substitution-panel");

    for (const [width, height] of [
      [852, 393],
      [932, 430],
    ]) {
      await page.setViewportSize({ width, height });
      for (const control of [
        panel.getByRole("button", { name: "Send In to Run" }),
        decision.getByRole("button", { name: "Skip" }),
      ]) {
        // Only the page itself scrolls under a finger; hidden containers do not.
        const inView = await control.evaluate((el) => {
          document.querySelector("main")!.scrollTop = 0;
          window.scrollTo(0, 0);
          window.scrollTo(0, el.getBoundingClientRect().top - window.innerHeight / 2);
          const { x, y, width, height } = el.getBoundingClientRect();
          const top = document.elementFromPoint(x + width / 2, y + height / 2);
          return el === top || el.contains(top);
        });
        expect(inView, `${await control.textContent()} at ${width}x${height}`).toBe(true);
      }
    }
  });
});
