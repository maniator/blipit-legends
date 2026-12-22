import { expect, type Page, test } from "@playwright/test";

import { enter3D, loadDecision, SOFTWARE_3D, startGameIn3D } from "../utils/helpers";

/** Photo mode in the real app: the game stands still, the picture is real, nothing is lost. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const SCREENS = [
  [320, 568],
  [360, 640],
  [390, 844],
  [844, 390],
  [667, 240],
  [820, 1180],
  [1280, 720],
] as const;

const openPhoto = async (page: Page) => {
  // The button steps aside with the other controls, too soon for a slow machine to press it.
  await page.keyboard.press("p");
  await expect(page.getByTestId("photo-mode")).toBeVisible();
};

/** Buttons of photo mode that are cut off, too small to touch or under something else. */
const problems = (page: Page, screen: string) =>
  page.getByTestId(screen).evaluate((root) => {
    const box = root.getBoundingClientRect();
    return [...root.querySelectorAll<HTMLElement>("button, a, label")].flatMap((element) => {
      const r = element.getBoundingClientRect();
      const name = element.textContent ?? "?";
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      const found: string[] = [];
      if (r.left < box.left || r.right > box.right + 1) found.push(`"${name}" is cut off`);
      if (r.top < box.top || r.bottom > box.bottom + 1) found.push(`"${name}" is cut off`);
      if (r.height < 43.5 || r.width < 43.5) found.push(`"${name}" is small`);
      if (!element.contains(hit)) found.push(`"${name}" is covered`);
      return found;
    });
  });

test.describe("Photo mode", { tag: "@desktop-only" }, () => {
  test("holds the game still, saves a real picture and lets the game go on", async ({ page }) => {
    await enter3D(page, { pacing: "fast" });
    await startGameIn3D(page);
    // On the smallest phones the beta note pushes the bottom of the picture off the page.
    await page.getByRole("button", { name: "Got it" }).click();
    const log = page.getByTestId("log-panel");
    await expect(page.getByTestId("bug-count")).not.toHaveText("0-0", { timeout: 120_000 });
    await openPhoto(page);
    const count = page.getByTestId("bug-count");
    const frozen = [await count.textContent(), await log.textContent()];

    for (const [width, height] of SCREENS)
      await test.step(`${width}x${height}`, async () => {
        await page.setViewportSize({ width, height });
        await expect.poll(() => problems(page, "photo-mode")).toEqual([]);
      });

    await page.getByRole("button", { name: "Take photo" }).click();
    const save = page.getByRole("link", { name: "Save" });
    await expect(save).toBeVisible({ timeout: 60_000 });
    for (const [width, height] of SCREENS)
      await test.step(`preview at ${width}x${height}`, async () => {
        await page.setViewportSize({ width, height });
        await expect.poll(() => problems(page, "photo-preview")).toEqual([]);
      });

    const [download] = await Promise.all([page.waitForEvent("download"), save.click()]);
    expect(download.suggestedFilename()).toMatch(/-at-.*-(top|bottom)-\d+-\d{6}\.jpg$/);
    const picture = await page.getByAltText("The photo you just took").evaluate((element) => {
      const image = element as HTMLImageElement;
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0, 64, 64);
      const { data } = context.getImageData(0, 0, 64, 64);
      const shades = new Set<number>();
      for (let i = 0; i < data.length; i += 4) shades.add((data[i] >> 4) * 16 + (data[i + 1] >> 4));
      return { longest: Math.max(image.naturalWidth, image.naturalHeight), shades: shades.size };
    });
    expect(picture.longest).toBeGreaterThan(1900);
    expect(picture.shades).toBeGreaterThan(20);

    // Longer than several pitches take at this speed.
    await page.waitForTimeout(12_000);
    expect([await count.textContent(), await log.textContent()]).toEqual(frozen);

    await page.getByRole("button", { name: "Back to game" }).click();
    await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect.poll(() => log.textContent(), { timeout: 120_000 }).not.toBe(frozen[1]);
  });

  test("cannot be opened over a waiting decision, which stays as it was", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    const panel = page.getByTestId("manager-decision-panel");
    await expect(panel).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole("button", { name: "Take a photo" })).toBeDisabled();
    await page.keyboard.press("p");
    await expect(page.getByTestId("photo-mode")).toHaveCount(0);
    await page.getByRole("button", { name: "Send up pinch hitter" }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Take a photo" })).toBeEnabled();
  });
});
