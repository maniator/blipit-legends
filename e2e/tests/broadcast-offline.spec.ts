import { expect, test } from "@playwright/test";

import {
  pauseGame,
  saveCurrentGame,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test.describe("3D Broadcast PWA assets", { tag: "@desktop-only" }, () => {
  test.afterEach(async ({ context }) => {
    await context.setOffline(false);
  });

  test("downloads 3D assets only on demand and reuses them offline", async ({ page, context }) => {
    await startGameViaPlayBall(page, { seed: "broadcast-offline" });
    await waitForLogLines(page, 5);
    await pauseGame(page);
    await saveCurrentGame(page);
    await page.getByRole("button", { name: /close/i }).click();
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    const getBroadcastCacheEntries = () =>
      page.evaluate(async () => {
        const keys = await caches.keys();
        const requests = await Promise.all(
          keys.map(async (key) => (await caches.open(key)).keys()),
        );
        return requests
          .flat()
          .map((request) => new URL(request.url).pathname)
          .filter(
            (path) =>
              path.includes("/broadcast/") ||
              /\/assets\/(?:broadcast-|BroadcastCanvas-).*\.js$/.test(path),
          );
      });
    expect(await getBroadcastCacheEntries()).toEqual([]);

    // A full document reload intentionally clears the in-memory game provider.
    // Restore the actual saved game using the same offline-capable storage UI.
    const restoreSavedGame = async () => {
      await page.goto("/", { waitUntil: "domcontentloaded" });
      await page.getByTestId("home-load-saves-button").click();
      await page.getByTestId("load-save-button").first().click();
      await expect(page.getByTestId("scoreboard")).toBeVisible();
      await pauseGame(page);
    };

    // Cold 3D mode must fail gracefully without uncached optional payloads.
    const score = await page.getByTestId("scoreboard").textContent();
    await context.setOffline(true);
    await page.getByTestId("field-view-mode").selectOption("broadcast");
    await expect(page.getByTestId("broadcast-error")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("field-view-mode")).toHaveValue("classic");
    await expect(page.getByTestId("field-view")).toBeVisible();

    // Reconnect without a reload. Chromium remembers rejected module imports
    // for the life of a document, so reloading here used to hide a dead end.
    await expect(page.getByTestId("broadcast-error")).toContainText("Reconnect");
    await context.setOffline(false);
    await page.getByTestId("field-view-mode").selectOption("broadcast");
    const viewport = page.getByTestId("broadcast-viewport");
    await expect(viewport).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    await expect(page.getByTestId("scoreboard")).toHaveText(score ?? "");
    await expect(page.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");

    await expect
      .poll(getBroadcastCacheEntries)
      .toEqual(
        expect.arrayContaining([
          expect.stringMatching(/\.glb$/),
          expect.stringMatching(/broadcast-.*\.js$/),
        ]),
      );

    // Reload offline, exercising the service worker rather than only browser memory.
    await context.setOffline(true);
    await restoreSavedGame();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expect(viewport).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    await expect(page.getByTestId("field-view-mode")).toHaveValue("broadcast");
  });
});
