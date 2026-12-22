import { expect, test } from "@playwright/test";

import { enter3D, fastForward, setClockSpeed, SOFTWARE_3D, startGameIn3D } from "../utils/helpers";

/** The best plays of a finished game, watched from the final card. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 600_000 });

const SCREENS = [
  [320, 568],
  [390, 844],
  [844, 390],
  [667, 240],
  [1280, 720],
] as const;

test.describe("3D Broadcast highlights", { tag: "@desktop-only" }, () => {
  test("a managed game ends with highlights that show the score as it stood", async ({ page }) => {
    await fastForward(page);
    await enter3D(page, { pacing: "instant" });
    await page.addInitScript(() => {
      localStorage.setItem("_e2eNoInningPause", "1");
      localStorage.setItem("speed", "150");
      // Manager Mode asks along the way; the last button always lets the game go on.
      setInterval(() => {
        const panel = document.querySelector('[data-testid="manager-decision-panel"]');
        [...(panel?.querySelectorAll("button") ?? [])].at(-1)?.click();
      }, 200);
    });
    await startGameIn3D(page, { seed: "highlights", managedTeam: "0" });

    const finalCard = page.getByTestId("broadcast-final");
    await expect(finalCard).toBeVisible({ timeout: 500_000 });
    const score = () =>
      Promise.all([0, 1].map((team) => page.getByTestId(`bug-score-${team}`).innerText()));
    const final = await score();

    await setClockSpeed(page, 1);
    await page.getByTestId("watch-highlights").click();
    const bar = page.getByTestId("highlights-bar");
    const caption = page.getByTestId("highlight-caption");
    await expect(bar).toContainText(/Highlight 1\/[5-8]/);
    await expect(caption).toContainText(/(Top|Bottom) of the \d+(st|nd|rd|th)/);
    await expect(finalCard).toBeHidden();

    for (const [width, height] of SCREENS) {
      await test.step(`${width} by ${height}`, async () => {
        await page.setViewportSize({ width, height });
        // The controls go away when nothing moves, and come back with the pointer.
        await page.mouse.move(width / 3, height / 3);
        await page.mouse.move(width / 3 + 5, height / 3 + 5);
        await page.getByRole("button", { name: /this highlight again|Previous/ }).click();
        for (const part of [bar, caption]) {
          await part.scrollIntoViewIfNeeded();
          const [box, stage] = await Promise.all([
            part.boundingBox(),
            page.getByTestId("broadcast-stage").boundingBox(),
          ]);
          expect(box!.x).toBeGreaterThanOrEqual(stage!.x - 1);
          expect(box!.x + box!.width).toBeLessThanOrEqual(stage!.x + stage!.width + 1);
          expect(box!.y).toBeGreaterThanOrEqual(stage!.y - 1);
          expect(box!.y + box!.height).toBeLessThanOrEqual(stage!.y + stage!.height + 1);
        }
      });
    }

    await setClockSpeed(page, 20);
    // Left alone, they run to the end and hand back the final card with the real result.
    await expect(finalCard).toBeVisible({ timeout: 120_000 });
    expect(await score()).toEqual(final);

    await setClockSpeed(page, 1);
    await page.getByTestId("watch-highlights").click();
    await page.getByRole("button", { name: "Done" }).click();
    await expect(finalCard).toBeVisible();
  });
});
