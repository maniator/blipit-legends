import { expect, test } from "@playwright/test";

import { resetAppState, startGameViaPlayBall } from "../utils/helpers";

/** New users with small phones saw a game without its field: the controls had taken all the room. */
test.describe("Classic game on a small phone", { tag: "@desktop-only" }, () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test("Manager Mode leaves the field and the pause button in view", async ({ page }) => {
    await resetAppState(page);
    await startGameViaPlayBall(page, { seed: "smallphone1", managedTeam: "0" });
    await expect(page.getByTestId("strategy-button")).toBeAttached();

    const box = async (testId: string) => (await page.getByTestId(testId).boundingBox())!;
    const stats = await box("log-panel");
    const field = await box("field-view");
    expect(field.height).toBeGreaterThan(130);
    expect(field.y + field.height).toBeLessThanOrEqual(stats.y);
    const pause = (await page.getByRole("button", { name: /^pause/i }).boundingBox())!;
    expect(pause.y).toBeGreaterThan(field.y + field.height);
    expect(pause.y + pause.height).toBeLessThanOrEqual(stats.y);

    // Everything below can still be scrolled to.
    const tuning = page.getByTestId("manager-decision-tuning-toggle");
    await tuning.scrollIntoViewIfNeeded();
    await tuning.click();
  });

  test("Play Ball fits the screen and stays clear of the header", async ({ page }) => {
    await resetAppState(page);
    await page.goto("/exhibition/new");
    const play = page.getByTestId("play-ball-button");
    await expect(play).toBeInViewport({ ratio: 1 });
    const seed = page.getByTestId("seed-input");
    await expect(seed).toBeInViewport({ ratio: 1 });
    const field = (await seed.boundingBox())!;
    expect(field.y + field.height).toBeLessThanOrEqual((await play.boundingBox())!.y);
    const header = (await page.getByTestId("global-header").boundingBox())!;
    expect((await play.boundingBox())!.y).toBeGreaterThanOrEqual(header.y + header.height);
  });
});
