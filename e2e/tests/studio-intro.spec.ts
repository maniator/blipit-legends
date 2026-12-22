import { expect, test } from "@playwright/test";

// Every other test starts as if the intro had been shown (playwright.config.ts).
test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Studio intro", () => {
  test("plays on the first visit, leaves by itself, and never comes back", async ({ page }) => {
    await page.goto("/");
    const intro = page.getByTestId("studio-intro");
    await expect(intro).toBeVisible();
    // The app is ready underneath while the intro still plays.
    await expect(page.getByTestId("home-screen")).toBeAttached();
    await expect(intro).toBeHidden({ timeout: 15_000 });
    await expect(page.getByTestId("home-new-game-button")).toBeInViewport();

    await page.reload();
    await expect(page.getByTestId("home-screen")).toBeVisible();
    await expect(intro).toBeHidden();
  });

  test("a tap skips it without pressing what is underneath", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Skip intro" }).click();
    await expect(page.getByTestId("studio-intro")).toBeHidden({ timeout: 2_000 });
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByTestId("home-screen")).toBeVisible();
  });

  test("fills the screen, also after turning the phone, and keeps the app out of reach", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 412, height: 800 });
    await page.goto("/");
    const intro = page.getByTestId("studio-intro");
    await expect(intro).toBeVisible();
    expect(await intro.evaluate((dialog) => dialog.matches(":modal"))).toBe(true);

    const drawnShape = () =>
      intro.locator("canvas").evaluate((canvas: HTMLCanvasElement) => {
        const sharpness = Math.min(window.devicePixelRatio, 2);
        return [canvas.width / sharpness, canvas.height / sharpness].map(Math.round);
      });
    expect(await drawnShape()).toEqual([412, 800]);
    await page.setViewportSize({ width: 800, height: 412 });
    await expect.poll(drawnShape).toEqual([800, 412]);
  });

  test("Escape skips it", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("studio-intro")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("studio-intro")).toBeHidden({ timeout: 2_000 });
  });

  test("a link to another page goes straight there", async ({ page }) => {
    await page.goto("/teams");
    await expect(page.getByTestId("manage-teams-screen")).toBeVisible();
    await expect(page.getByTestId("studio-intro")).toBeHidden();
  });

  test("it stays away when less motion is asked for", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("home-screen")).toBeVisible();
    await expect(page.getByTestId("studio-intro")).toBeHidden();
  });
});
