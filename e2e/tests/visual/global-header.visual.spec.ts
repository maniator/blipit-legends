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
        const home = page.getByTestId("header-home");
        const box = (await home.boundingBox())!;
        let last = box.x + box.width;
        expect(box.x).toBeGreaterThanOrEqual(0);
        expect(box.height).toBeGreaterThanOrEqual(44);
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
});
