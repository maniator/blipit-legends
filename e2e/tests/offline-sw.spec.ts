import { expect, test } from "@playwright/test";

import { resetAppState, startGameViaPlayBall, waitForLogLines } from "../utils/helpers";

test.describe("Offline — service worker navigation fallback", { tag: "@desktop-only" }, () => {
  test.afterEach(async ({ context }) => {
    await context.setOffline(false);
  });

  test("navigates offline to a client-side route and renders app shell", async ({
    page,
    context,
  }) => {
    test.setTimeout(60_000);

    // Step 1: Load the app while online so the SW installs, activates, and precaches all assets
    await resetAppState(page);

    // Step 2: Wait for the SW to be active (ready resolves once SW is activated).
    // Use .then(() => true) so Playwright receives a JSON-serializable boolean
    // instead of a non-serializable ServiceWorkerRegistration object.
    await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));

    // Step 3: Reload so the SW claims the page and navigator.serviceWorker.controller
    // is set; then wait until controller is non-null before proceeding.
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);

    // Step 4: Switch to offline mode
    await context.setOffline(true);

    // Both home illustrations must be available even if the phone turns while offline.
    await page.reload({ waitUntil: "domcontentloaded" });
    const art = page.getByTestId("home-art");
    const sources = new Set<string>();
    for (const [width, height, expected] of [
      [1360, 900, 1],
      [390, 844, 2],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(art).toBeVisible();
      await expect
        .poll(async () => {
          const source = await art.evaluate(async (image: HTMLImageElement) => {
            if (!image.complete || !image.naturalWidth) return null;
            const stored = await caches.match(image.currentSrc, { ignoreSearch: true });
            return stored?.ok ? image.currentSrc : null;
          });
          if (source) sources.add(source);
          return sources.size;
        })
        .toBe(expected);
    }
    await page.setViewportSize({ width: 1280, height: 800 });

    // Step 5: Navigate directly to a client-side route while offline
    await page.goto("/exhibition/new", { waitUntil: "domcontentloaded" });

    // Step 6: Assert the app shell rendered (not a network error page)
    await expect(page.getByTestId("exhibition-setup-page")).toBeVisible({ timeout: 15_000 });

    // Step 7: A game starts, and on the new engine, which is a file of its own.
    await startGameViaPlayBall(page, { seed: "offline" });
    await waitForLogLines(page, 3);

    // Step 8: The help is a separate static site, saved by the same service worker,
    // including its search index.
    await page.goto("/help/saves/?ref=shared");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Saves");
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByRole("textbox", { name: "Search" }).fill("shortstop");
    await expect(page.getByRole("dialog").getByRole("link").first()).toBeVisible();
  });
});
