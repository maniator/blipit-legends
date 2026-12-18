import { expect, type Page, test } from "@playwright/test";

import { loadFixture, pauseGame } from "../utils/helpers";

async function openClassic(page: Page) {
  await loadFixture(page, "pr-regression-inning8-save.json", "pr-regression-teams.json");
  await pauseGame(page);
  await expect(page.getByTestId("field-view")).toBeVisible();
}

test.describe("Game page scrolling", { tag: "@mobile-only" }, () => {
  test("rotation keeps the diamond intact and the stats and log reachable", async ({ page }) => {
    await openClassic(page);
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [915, 412],
      [393, 659],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => window.scrollTo(0, 0));
      const field = page.getByTestId("field-view");
      const log = page.getByTestId("log-panel");
      const box = await field.boundingBox();
      expect(box?.height, "diamond height at " + width).toBeGreaterThan(180);
      expect((await log.boundingBox())!.y).toBeGreaterThanOrEqual(box!.y + box!.height);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(page.getByRole("button", { name: "Expand play-by-play" })).toBeInViewport();
      await page.getByRole("button", { name: "Expand play-by-play" }).click();
      await expect(page.getByTestId("play-by-play-log")).toBeVisible();
      await page.getByRole("button", { name: "Collapse play-by-play" }).click();
      await page.getByTestId("pause-play-button").scrollIntoViewIfNeeded();
      await expect(page.getByTestId("pause-play-button")).toBeInViewport();
    }
  });

  test(
    "a touch swipe over Classic scrolls the document",
    { tag: "@chromium-only" },
    async ({ page }) => {
      await openClassic(page);
      await page.evaluate(() => window.scrollTo(0, 0));
      const box = (await page.getByTestId("field-view").boundingBox())!;
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      const cdp = await page.context().newCDPSession(page);
      try {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        for (const dy of [32, 64, 96, 128]) {
          await cdp.send("Input.dispatchTouchEvent", {
            type: "touchMove",
            touchPoints: [{ x, y: y - dy }],
          });
        }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
        await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(32);
      } finally {
        await cdp.detach();
      }
    },
  );
});
