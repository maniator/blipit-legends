import { expect, type Page, test } from "@playwright/test";

import { resetAppState, startGameViaPlayBall } from "../utils/helpers";

/** From now on nothing fits on the device any more, or it does again. */
const setFull = (page: Page, full: boolean) =>
  page.evaluate((value) => Object.assign(window, { deviceIsFull: value }), full);

/** Fails database writes as Chrome does on a full disk. A real one takes a disk of its own. */
const useDeviceThatCanFill = (page: Page) =>
  page.addInitScript(() => {
    const real = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (...args: Parameters<typeof real>) {
      if (args[1] === "readwrite" && (window as { deviceIsFull?: boolean }).deviceIsFull) {
        throw new DOMException("Encountered full disk", "QuotaExceededError");
      }
      return real.apply(this, args);
    };
  });

test("a game on a full device says it isn't saved, until it is again", async ({ page }) => {
  await useDeviceThatCanFill(page);
  await page.addInitScript(() => {
    const sent: unknown[] = [];
    const blipitReport = (name: string, details: object) => void sent.push([name, details]);
    Object.assign(window, { sent, blipitReport });
  });
  await resetAppState(page);
  await startGameViaPlayBall(page);
  await setFull(page, true);
  const note = page.getByRole("alert").filter({ hasText: "This game isn't being saved" });
  await expect(note).toBeVisible({ timeout: 30_000 });

  await page.evaluate(async () => {
    const voices = await caches.open("ballgame-booth-voices-1");
    await voices.put("/voice", new Response(new Uint8Array(2_000_000)));
  });
  await note.getByRole("button", { name: "Free up space" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Remove Studio voices" }).click();
  await expect(dialog).toContainText("freed about 2 MB");
  expect(await page.evaluate(() => caches.has("ballgame-booth-voices-1"))).toBe(false);

  await setFull(page, false);
  await expect(dialog).toContainText("BlipIt can save again", { timeout: 30_000 });
  await dialog.getByRole("button", { name: "Close dialog" }).click();
  await expect(note).toBeHidden();
  const sent = await page.evaluate(() =>
    (window as unknown as { sent: [string, { what?: string }][] }).sent
      .filter(([name]) => name.startsWith("storage_"))
      .map(([name, { what }]) => [name, what]),
  );
  expect(sent).toEqual([["storage_full", "game"], ["storage_freed", undefined]]); // prettier-ignore
});

test("the notice below a page leaves its buttons within reach on a small phone", async ({
  page,
}) => {
  await useDeviceThatCanFill(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await resetAppState(page);
  await page.goto("/teams");
  await expect(page.getByRole("button", { name: /Delete/ }).first()).toBeVisible();
  await setFull(page, true);
  page.on("dialog", (dialog) => void dialog.accept());
  await page
    .getByRole("button", { name: /Delete/ })
    .first()
    .click();
  const notice = page.getByTestId("space-notice");
  await expect(notice).toContainText("Some changes to your teams weren’t saved.");
  await notice.getByRole("button", { name: "Free up space" }).click();
  await expect(page.getByRole("dialog")).toBeInViewport();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await notice.getByRole("button", { name: "Dismiss space notice" }).click();
  await expect(notice).toBeHidden();
});
