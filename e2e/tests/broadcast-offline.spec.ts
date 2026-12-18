import { expect, test } from "@playwright/test";

import { BROADCAST_ASSET_DIGESTS } from "../../src/features/gameplay/broadcast/cache/assetDigests";
import { VIEWER_CHUNK_CACHE } from "../../src/features/gameplay/broadcast/cache/viewerChunks";
import {
  pauseGame,
  resumeGame,
  saveCurrentGame,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] } });

test.describe("3D Broadcast PWA assets", { tag: "@desktop-only" }, () => {
  test.afterEach(async ({ context }) => {
    await context.setOffline(false);
  });

  const offline3D = "downloads 3D assets only on demand and reuses them offline";
  test(offline3D, { tag: "@webgl" }, async ({ page, context }) => {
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
    // The installed shell must support both field orientations offline.
    const appManifest = await page.evaluate(async () => {
      const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
      return (await fetch(link!.href)).json();
    });
    expect(appManifest).toMatchObject({
      start_url: "/",
      display: "standalone",
      orientation: "any",
    });
    await page.getByTestId("field-view-mode").selectOption("broadcast");
    await expect(page.getByTestId("broadcast-error")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("field-view-mode")).toHaveValue("classic");
    await expect(page.getByTestId("field-view")).toBeVisible();

    // An updated shell can inherit the previous release's complete optional
    // cache. It is still cold for the current build.
    await page.evaluate(async (name) => {
      const cache = await caches.open(name);
      for (const chunk of ["BroadcastCanvas-previous.js", "broadcast-three-previous.js"]) {
        await cache.put(
          "/assets/" + chunk,
          new Response("export default {};", { headers: { "Content-Type": "text/javascript" } }),
        );
      }
    }, VIEWER_CHUNK_CACHE);
    await page.getByTestId("field-view-mode").selectOption("broadcast");
    await expect(page.getByTestId("field-view-mode")).toHaveValue("classic");
    await expect(page.getByTestId("scoreboard")).toHaveText(score ?? "");
    // Reconnect without a reload. Chromium remembers rejected module imports
    // for the life of a document, so reloading here used to hide a dead end.
    await expect(page.getByTestId("broadcast-error")).toContainText("Reconnect");
    await context.setOffline(false);
    await page.getByTestId("field-view-mode").selectOption("broadcast");
    const viewport = page.getByTestId("broadcast-viewport");
    await expect(viewport).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    await expect(page.getByTestId("scoreboard")).toHaveText(score ?? "");
    await expect(page.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");

    const manifest = await page.locator('meta[name="broadcast-chunks"]').getAttribute("content");
    const current = manifest?.split(" ") ?? [];
    expect(current).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^\/assets\/BroadcastCanvas-.*\.js$/),
        expect.stringMatching(/^\/assets\/broadcast-three-.*\.js$/),
      ]),
    );
    await expect
      .poll(getBroadcastCacheEntries)
      .toEqual(expect.arrayContaining([...current, expect.stringMatching(/\.glb$/)]));

    // Reload offline, exercising the service worker rather than only browser memory.
    await context.setOffline(true);
    await restoreSavedGame();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expect(viewport).toHaveAttribute("data-ready", "true", { timeout: 30_000 });
    await expect(page.getByTestId("field-view-mode")).toHaveValue("broadcast");
  });

  test("recovers a cold stadium mix on reconnect and decodes every cached effect offline", async ({
    page,
    context,
  }) => {
    const sounds = Object.keys(BROADCAST_ASSET_DIGESTS).filter((path) =>
      path.startsWith("/broadcast/audio/"),
    );
    expect(sounds.length).toBeGreaterThan(0);
    await startGameViaPlayBall(page, { seed: "stadium-offline" });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    await resumeGame(page);
    await page
      .getByLabel("Game viewing mode", { exact: true })
      .getByText("Stadium audio", { exact: true })
      .click();
    await context.setOffline(true);
    const failed = new Set<string>();
    page.on("requestfailed", (request) => {
      const path = new URL(request.url()).pathname;
      if (sounds.includes(path)) failed.add(path);
    });
    for (const name of ["Crowd volume", "Stadium ambience volume", "Sound effects volume"]) {
      await page.getByRole("slider", { name }).fill("0.5");
    }
    await expect.poll(() => failed.size).toBe(sounds.length);
    await context.setOffline(false);
    await expect
      .poll(() =>
        page.evaluate(async (paths) => {
          const entries = await Promise.all(paths.map((path) => caches.match(path)));
          return entries.filter(Boolean).length;
        }, sounds),
      )
      .toBe(sounds.length);
    await context.setOffline(true);
    const decoded = await page.evaluate(async (paths) => {
      const audio = new AudioContext();
      try {
        return await Promise.all(
          paths.map(async (path) => {
            const bytes = await (await fetch(path)).arrayBuffer();
            return (await audio.decodeAudioData(bytes)).duration;
          }),
        );
      } finally {
        await audio.close();
      }
    }, sounds);
    expect(decoded.every((duration) => duration > 0)).toBe(true);
  });
});
