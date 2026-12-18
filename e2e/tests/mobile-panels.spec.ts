import { expect, test } from "@playwright/test";

import { importTeamsFixture, loadFixture, pauseGame } from "../utils/helpers";

test.describe("Narrow phone controls", { tag: "@mobile-only" }, () => {
  test("navigation, pitch, tuning and audio controls have touch targets in either orientation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loadFixture(page, "pr-regression-inning8-save.json", "pr-regression-teams.json");
    await pauseGame(page);
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height });
      const controls = [
        page.getByTestId("back-to-home-button"),
        page.getByTestId("saves-button"),
        page.getByTestId("instructions-help-button"),
        page.getByTestId("pause-play-button"),
        page.getByTestId("next-pitch"),
        page.getByTestId("manager-decision-tuning-toggle"),
        page.getByTestId("speed-slider"),
        page.getByRole("slider", { name: "Announcement volume" }),
        page.getByRole("slider", { name: "Music volume" }),
        page.getByRole("button", { name: /mute music/i }),
        page.getByRole("button", { name: /mute announcements/i }),
      ];
      for (const control of controls) {
        await control.scrollIntoViewIfNeeded();
        await expect(control).toBeInViewport({ ratio: 0.98 });
        const box = (await control.boundingBox())!;
        expect(Math.min(box.height, box.width), String(control)).toBeGreaterThanOrEqual(44);
        await control.tap({ trial: true });
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
    }
  });

  test("post-game navigation fits on one row on a narrow phone", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loadFixture(page, "finished-game.json");
    const home = page.getByTestId("back-to-home-button");
    await home.scrollIntoViewIfNeeded();
    const top = (await home.boundingBox())!.y;
    for (const id of ["new-game-button", "saves-button", "instructions-help-button"]) {
      const button = page.getByTestId(id);
      await expect(button).toBeInViewport({ ratio: 1 });
      const box = (await button.boundingBox())!;
      expect(box.height, id).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.y - top), id).toBeLessThanOrEqual(1);
      await button.tap({ trial: true });
    }
  });

  test("team actions fit their cards and the editor scrolls through the entire roster", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await importTeamsFixture(page, "pr-regression-teams.json", { returnHome: false });
    const teams = page.getByTestId("manage-teams-screen");
    expect(await teams.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    const card = page.getByTestId("custom-team-list-item").first();
    const bounds = (await card.boundingBox())!;
    const buttons = card.getByRole("button");
    await expect(buttons).toHaveCount(4);
    for (const button of await buttons.all()) {
      const box = (await button.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x).toBeGreaterThanOrEqual(bounds.x);
      expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    }
    await card.getByTestId("custom-team-edit-button").tap();
    const shell = page.getByTestId("manage-teams-editor-shell");
    await expect(page.getByTestId("custom-team-name-input")).toBeVisible();
    for (const [width, height] of [
      [320, 568],
      [568, 320],
    ]) {
      await page.setViewportSize({ width, height });
      await shell.evaluate((el) => {
        el.scrollTop = el.scrollHeight;
      });
      await expect(page.getByTestId("custom-team-save-button")).toBeInViewport({ ratio: 0.95 });
      expect(await shell.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
  });

  test("decision tuning keeps focus, works in landscape and returns to the toggle", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await loadFixture(
      page,
      "pending-decision-pinch-hitter.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    await pauseGame(page);
    const toggle = page.getByTestId("manager-decision-tuning-toggle");
    await toggle.tap();
    const panel = page.getByTestId("manager-decision-tuning-panel");
    const close = page.getByTestId("manager-decision-tuning-close");
    const reset = page.getByTestId("manager-decision-tuning-reset");
    await expect(close).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(reset).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(close).toBeFocused();
    await expect(panel).toHaveCSS("background-color", /^rgb\(/);
    await page.setViewportSize({ width: 568, height: 320 });
    await reset.tap();
    await page.getByTestId("manager-decision-tuning-reset-cancel").tap();
    await expect(reset).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(panel).not.toBeVisible();
  });
});
