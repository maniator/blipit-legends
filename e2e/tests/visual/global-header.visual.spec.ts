import { expect, test } from "@playwright/test";

import { disableAnimations, resetAppState } from "../../utils/helpers";

test.describe("Header and start screen", { tag: "@desktop-only" }, () => {
  test("one row of named touch targets at each breakpoint", async ({ page }) => {
    await resetAppState(page);
    await disableAnimations(page);
    const header = page.getByTestId("global-header");
    await expect(header).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [320, 360, 390, 430, 559, 560, 768, 1023, 1024, 1360, 1440]) {
      await test.step(`${width}px`, async () => {
        await page.setViewportSize({ width, height: width < 360 ? 568 : 844 });
        await expect(page.getByTestId("header-more")).toHaveCount(width < 560 ? 1 : 0);
        const home = page.getByTestId("header-home");
        const box = (await home.boundingBox())!;
        let last = box.x + box.width;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.height).toBeGreaterThanOrEqual(44);
        expect(box.width).toBeGreaterThanOrEqual(44);
        await expect(home).toHaveAccessibleName(/Home/i);
        const actions =
          width < 560
            ? ["leagues", "teams", "more"]
            : ["leagues", "teams", "saves", "stats", "help", "settings"];
        for (const name of actions) {
          const action = page.getByTestId(`header-${name}`);
          await expect(action).toHaveAccessibleName(/\S/);
          const button = (await action.boundingBox())!;
          expect(button.x, name).toBeGreaterThanOrEqual(last - 0.5);
          expect(button.width, name).toBeGreaterThanOrEqual(44);
          expect(button.height, name).toBeGreaterThanOrEqual(44);
          expect(
            Math.abs(button.y + button.height / 2 - (box.y + box.height / 2)),
            name,
          ).toBeLessThan(2);
          last = button.x + button.width;
        }
        expect(last).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          width,
        );
        await expect(page.getByTestId("home-new-game-button")).toBeInViewport({ ratio: 1 });
        if ([320, 390, 768, 1024, 1440].includes(width)) {
          await expect(header).toHaveScreenshot(`header-${width}.png`);
        }
      });
    }
  });

  test("More and its volume settings fit at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await resetAppState(page);
    await disableAnimations(page);
    await page.getByTestId("header-more").click();
    const header = page.getByTestId("global-header");
    await expect(header).toHaveScreenshot("more-320.png");
    await page.getByTestId("header-settings").click();
    await expect(page.getByLabel("Music volume")).toBeInViewport({ ratio: 1 });
    await expect(page.getByTestId("header-close")).toBeInViewport({ ratio: 1 });
  });
});
