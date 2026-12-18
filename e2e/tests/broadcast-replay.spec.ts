import { expect, test } from "@playwright/test";

import {
  CAMERA,
  logEntries,
  MODE,
  openBroadcast,
  QUALITY,
  startPausedGame,
} from "./broadcast-test-helpers";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test(
  "replay seeks and changes camera independently of the paused game",
  { tag: ["@chromium-only", "@webgl"] },
  async ({ page }) => {
    await startPausedGame(page);
    await openBroadcast(page);
    await page.getByTestId(QUALITY).selectOption("low");
    await page.getByTestId("speed-slider").fill("3");
    const step = page.getByTestId("next-pitch");
    const line = page.getByTestId("scoreboard");
    const scorebug = page.getByTestId("broadcast-scorebug");
    const before = await scorebug.getByRole("group", { name: "Current matchup" }).textContent();
    await step.click();
    const replay = page.getByRole("button", { name: "Replay last play" });
    await expect(replay).toBeEnabled();
    const log = await logEntries(page).allTextContents();
    const score = await line.textContent();
    const bug = await scorebug.textContent();
    await replay.click();
    await expect(step).toBeDisabled();
    const scrubber = page.getByRole("slider", { name: "Replay position" });
    // The first frame may still be at zero. Scrub forward and then back
    // to fire a real change even on the slowest software rendering path.
    await scrubber.fill("250");
    await scrubber.fill("0");
    await expect(page.getByRole("button", { name: "Play replay" })).toBeVisible();
    await expect(scorebug.getByRole("group", { name: "Current matchup" })).toHaveText(before ?? "");
    await page.getByTestId(CAMERA).selectOption("batter");
    await page.getByRole("button", { name: "Half-speed replay" }).click();
    await page.getByRole("button", { name: "Play replay" }).click();
    await expect.poll(() => scrubber.inputValue()).not.toBe("0");
    await scrubber.fill("1000");
    await page.getByRole("button", { name: "Restart replay" }).click();
    await page.getByRole("button", { name: "Exit replay" }).click();
    await expect(step).toBeEnabled();
    await expect(scorebug).toHaveText(bug ?? "");
    await expect(line).toHaveText(score ?? "");
    expect(await logEntries(page).allTextContents()).toEqual(log);
    await expect(page.getByRole("button", { name: "Resume game" })).toBeVisible();
    await replay.click();
    await page.getByTestId(MODE).selectOption("classic");
    await openBroadcast(page);
    await expect(scrubber).toHaveCount(0);
    await expect(replay).toHaveCount(0);
    expect(await logEntries(page).allTextContents()).toEqual(log);
  },
);
