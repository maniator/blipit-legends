import { expect, test } from "@playwright/test";

import { resumeGame } from "../utils/helpers";
import { canvas, ERROR, logEntries, MODE, startPausedGame } from "./broadcast-test-helpers";

test.describe("3D Broadcast failure and loading isolation", () => {
  // Intercept the browser's module requests directly. Worker caching and
  // offline recovery have a separate production-worker test.
  test.use({ serviceWorkers: "block" });

  test("Classic starts without fetching 3D models or stadium assets", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      const path = new URL(request.url()).pathname;
      if (
        path.includes("/broadcast/") ||
        /\/assets\/(?:broadcast-|BroadcastCanvas-).*\.js$/.test(path)
      ) {
        requests.push(request.url());
      }
    });

    await startPausedGame(page);
    await expect(page.getByTestId(MODE)).toHaveValue("classic");
    await expect(page.getByTestId("field-view")).toBeVisible();
    await expect(canvas(page)).toHaveCount(0);
    expect(requests).toEqual([]);
  });

  test("an interrupted viewer import keeps the paused game and explains recovery", async ({
    page,
  }) => {
    await page.route("**/assets/BroadcastCanvas-*.js", (route) => route.abort());
    await startPausedGame(page);
    const playLog = await logEntries(page).allTextContents();
    await page.getByTestId(MODE).selectOption("broadcast");
    await expect(page.getByTestId(ERROR)).toContainText("save your game");
    await expect(page.getByTestId(ERROR)).toContainText("reload");
    await expect(page.getByTestId(MODE)).toHaveValue("classic");
    await expect(page.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");
    expect(await logEntries(page).allTextContents()).toEqual(playLog);
  });

  test("unsupported WebGL falls back without resetting the simulation", async ({ page }) => {
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      Object.defineProperty(HTMLCanvasElement.prototype, "getContext", {
        configurable: true,
        value: function (this: HTMLCanvasElement, contextId: string, ...args: unknown[]) {
          if (contextId.startsWith("webgl") || contextId === "experimental-webgl") return null;
          return Reflect.apply(original, this, [contextId, ...args]);
        },
      });
    });
    await startPausedGame(page);

    const scoreboard = page.getByTestId("scoreboard");
    const score = await scoreboard.textContent();
    const playLog = await logEntries(page).allTextContents();
    await page.getByTestId(MODE).selectOption("broadcast");

    await expect(page.getByTestId(ERROR)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId(MODE)).toHaveValue("classic");
    await expect(page.getByTestId("field-view")).toBeVisible();
    await expect(scoreboard).toHaveText(score ?? "");
    expect(await logEntries(page).allTextContents()).toEqual(playLog);

    await resumeGame(page);
    await expect.poll(() => logEntries(page).count()).toBeGreaterThan(playLog.length);
  });
});
