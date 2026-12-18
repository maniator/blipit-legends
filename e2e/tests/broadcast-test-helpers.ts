import { expect, type Page } from "@playwright/test";

import { pauseGame, startGameViaPlayBall, waitForLogLines } from "../utils/helpers";

export const MODE = "field-view-mode";
export const VIEWPORT = "broadcast-viewport";
export const QUALITY = "broadcast-quality";
export const CAMERA = "broadcast-camera";
export const ERROR = "broadcast-error";

export const logEntries = (page: Page) =>
  page.getByTestId("play-by-play-log").locator("[data-log-index]");
export const canvas = (page: Page) => page.getByTestId(VIEWPORT).locator("canvas");

export async function startPausedGame(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem("speed", "150");
    localStorage.setItem("_e2eNoInningPause", "1");
    localStorage.setItem("announcementVolume", "0");
    localStorage.setItem("alertVolume", "0");
  });
  await startGameViaPlayBall(page, { seed: "broadcast-paused" });
  await waitForLogLines(page, 5);
  await pauseGame(page);
}

export async function openBroadcast(page: Page): Promise<void> {
  await page.getByTestId(MODE).selectOption("broadcast");
  await expect(page.getByTestId(VIEWPORT)).toHaveAttribute("data-ready", "true", {
    timeout: 30_000,
  });
  await expect(canvas(page)).toBeVisible();
  await expect(page.getByTestId(ERROR)).not.toBeVisible();
}
