import { expect, test } from "@playwright/test";

import {
  logEntries,
  MODE,
  openBroadcast,
  QUALITY,
  startPausedGame,
} from "./broadcast-test-helpers";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test(
  "a manual pitch presents once and never restarts autoplay",
  { tag: ["@chromium-only", "@webgl"] },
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
    // Capture the very first committed frame. A locator round trip on a software
    // renderer can outlive a play and return a detached Skip button.
    const held = await step.evaluate(
      (button: HTMLButtonElement) =>
        new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            observer.disconnect();
            reject(new Error("No manual presentation appeared"));
          }, 20_000);
          const observer = new MutationObserver(() => {
            const control = document.querySelector<HTMLButtonElement>(
              'button[aria-label="Skip current play"]',
            );
            if (!control) return;
            clearTimeout(timeout);
            observer.disconnect();
            const log = document.querySelectorAll(
              '[data-testid="play-by-play-log"] [data-log-index]',
            );
            resolve({
              visible: control.getBoundingClientRect().height > 0,
              disabled: button.disabled,
              entries: Array.from(log, (item) => item.textContent),
            });
            control.click();
          });
          observer.observe(document.body, { childList: true, subtree: true });
          button.click();
        }),
    );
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
