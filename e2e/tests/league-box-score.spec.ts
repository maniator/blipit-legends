import { expect, test } from "@playwright/test";

import { createAutogenSeason } from "../utils/helpers";

/** A finished league game opens its box score, and Back returns to the same spot. */
test.describe("League box score", { tag: "@league" }, () => {
  test("opens from the schedule and goes back to where it was", async ({ page }) => {
    await createAutogenSeason(page);
    const simulate = page.getByTestId("simulate-day-button");
    for (let day = 2; day <= 5; day++) {
      await simulate.click();
      await expect(page.getByText(`Day ${day} / 14`)).toBeVisible({ timeout: 60_000 });
      await expect(simulate).toBeEnabled({ timeout: 60_000 });
    }
    await page.goto(`${page.url()}/schedule`);
    const finished = page.getByRole("link", { name: /Open the box score/ });
    await expect(finished).toHaveCount(16);

    const lastGame = finished.last();
    await lastGame.scrollIntoViewIfNeeded();
    const before = (await lastGame.boundingBox())!.y;
    await lastGame.click();

    await expect(page.getByTestId("box-line-score")).toBeVisible();
    await expect(page.getByTestId("pitcher-results")).toContainText(/Win:.+Loss:/);
    await expect(page.getByRole("table", { name: /batting$/ })).toHaveCount(2);
    await expect(page.getByRole("table", { name: /pitching$/ })).toHaveCount(2);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);

    const player = page
      .getByRole("table", { name: /pitching$/ })
      .last()
      .getByRole("button")
      .first();
    await player.scrollIntoViewIfNeeded();
    const playerBefore = (await player.boundingBox())!.y;
    await player.click();
    await expect(page.getByTestId("season-player").getByRole("table").first()).toBeVisible();
    await page.getByRole("button", { name: "Back to Box score" }).click();
    await expect
      .poll(async () => Math.abs((await player.boundingBox())!.y - playerBefore))
      .toBeLessThan(3);

    await page.getByRole("button", { name: "Back to Schedule" }).click();
    await expect(lastGame).toBeVisible();
    await expect
      .poll(async () => Math.abs((await lastGame.boundingBox())!.y - before))
      .toBeLessThan(3);
  });
});
