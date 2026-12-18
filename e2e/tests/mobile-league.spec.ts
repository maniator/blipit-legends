import { expect, type Locator, test } from "@playwright/test";

import {
  advanceWizardStep,
  createAutogenSeason,
  createMixedManagedSeason,
  resetAppState,
} from "../utils/helpers";

/** The document can fit even when an inner flex item clips a control. */
async function expectNoClippedContent(panel: Locator) {
  const clipped = await panel.evaluate((root) =>
    [root, ...root.querySelectorAll("*")]
      .filter(
        (el) =>
          el.clientWidth > 0 &&
          el.scrollWidth > el.clientWidth + 1 &&
          getComputedStyle(el).overflowX !== "visible" &&
          !el.matches("input, select"),
      )
      .map((el) => el.getAttribute("data-testid") ?? el.tagName),
  );
  expect(clipped).toEqual([]);
}

test.describe("Mobile league management", { tag: "@mobile-only" }, () => {
  test("wizard controls and seed fields fit the smallest phone in both orientations", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await resetAppState(page);
    await page.goto("/leagues");
    await page.getByTestId("hub-start-autogen").click();
    const dialog = page.getByTestId("league-setup-wizard").getByRole("dialog");
    await expect(dialog).toBeVisible();
    for (let step = 1; step <= 5; step++) {
      for (const [width, height] of [
        [320, 568],
        [568, 320],
      ]) {
        await page.setViewportSize({ width, height });
        await expectNoClippedContent(dialog);
        // Leave room to read the section heading and use a complete control at once.
        const body = dialog.getByTestId("modal-body");
        expect((await body.boundingBox())!.height).toBeGreaterThanOrEqual(120);
        const action = step === 5 ? "create-season-button" : "wizard-next-button";
        const button = page.getByTestId(action);
        await button.scrollIntoViewIfNeeded();
        await expect(button).toBeInViewport({ ratio: 0.95 });
        if (step === 2 || step === 4) {
          const reroll = dialog.getByRole("button", { name: "Re-roll" });
          await reroll.scrollIntoViewIfNeeded();
          await expect(reroll).toBeInViewport({ ratio: 0.95 });
          await reroll.tap();
        }
      }
      if (step < 5) await advanceWizardStep(page);
    }
    await page.getByTestId("create-season-button").tap();
    await expect(page.getByTestId("season-home")).toBeVisible();
  });

  test("both game actions remain reachable in a managed schedule", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await createMixedManagedSeason(page);
    await expectNoClippedContent(page.getByTestId("season-home"));
    await page.getByTestId("season-nav-schedule").tap();
    const schedule = page.getByTestId("season-schedule");
    const managed = schedule
      .locator('[data-testid^="game-row-"]')
      .filter({
        has: page.locator('[data-testid^="play-game-"]'),
      })
      .first();
    const play = managed.locator('[data-testid^="play-game-"]');
    await play.scrollIntoViewIfNeeded();
    await expect(play).toBeInViewport({ ratio: 0.95 });
    const watch = managed.getByRole("button", { name: /Watch/ });
    await expect(watch).toBeInViewport({ ratio: 0.95 });
    await expectNoClippedContent(schedule);
  });

  test("an active season stays accessible after dismissing the warning", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await createAutogenSeason(page);
    const seasonUrl = page.url();
    await page.goto("/leagues/new");
    const wizard = page.getByTestId("league-setup-wizard");
    const abandon = wizard.getByRole("button", { name: "Abandon season" });
    const warning = page.getByRole("alertdialog");
    await expect(abandon).toBeVisible();
    expect(await wizard.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect((await abandon.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await abandon.tap();
    await expect(warning).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(warning).toBeHidden();
    await abandon.tap();
    await expect(warning).toBeVisible();
    await page.setViewportSize({ width: 568, height: 320 });
    await warning.getByRole("button", { name: "Cancel" }).tap();
    await expect(warning).toBeHidden();
    await wizard.getByRole("button", { name: "Continue current season" }).tap();
    await expect(page).toHaveURL(seasonUrl);
  });
});
