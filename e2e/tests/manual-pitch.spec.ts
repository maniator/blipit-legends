import { expect, test } from "@playwright/test";

import {
  logEntries,
  MODE,
  openBroadcast,
  QUALITY,
  startPausedGame,
} from "./broadcast-test-helpers";

test(
  "a manual pitch presents once and never restarts autoplay",
  { tag: "@chromium-only" },
  async ({ page }) => {
    await startPausedGame(page);
    const step = page.getByRole("button", { name: "Next pitch" });
    const paused = page.getByRole("button", { name: "Resume game" });
    const skip = page.getByRole("button", { name: "Skip current play" });
    const entries = logEntries(page);
    const start = await entries.count();
    await step.click();
    await expect.poll(() => entries.count()).toBeGreaterThan(start);
    await expect(paused).toBeVisible();

    await openBroadcast(page);
    await page.getByTestId(QUALITY).selectOption("low");
    await page.getByTestId("speed-slider").fill("0");
    const before = await entries.allTextContents();
    await step.click();
    // Inspect and activate the short-lived control in the same task, even
    // when the software renderer takes seconds to draw its next frame.
    const held = await skip.evaluate((button: HTMLButtonElement) => {
      const log = document.querySelectorAll('[data-testid="play-by-play-log"] [data-log-index]');
      const state = {
        visible: button.getBoundingClientRect().height > 0,
        disabled: document.querySelector<HTMLButtonElement>('[data-testid="next-pitch"]')?.disabled,
        entries: Array.from(log, (item) => item.textContent),
      };
      button.click();
      return state;
    });
    expect(held).toEqual({ visible: true, disabled: true, entries: before });
    await expect(step).toBeEnabled();
    await expect.poll(() => entries.count()).toBeGreaterThan(before.length);

    const settled = await entries.count();
    await step.click();
    await expect(skip).toBeVisible();
    await expect(step).toBeEnabled({ timeout: 30_000 });
    await expect.poll(() => entries.count()).toBeGreaterThan(settled);
    const result = await entries.allTextContents();
    await page.getByTestId(MODE).selectOption("classic");
    await expect(paused).toBeVisible();
    await expect(step).toBeEnabled();
    expect(await entries.allTextContents()).toEqual(result);
  },
);
