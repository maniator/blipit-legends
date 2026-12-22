import { expect, type Page, test } from "@playwright/test";

import { enter3D, loadDecision, SOFTWARE_3D, stage, startGameIn3D } from "../utils/helpers";

/** Ways to follow a game: television, a seat in the stands, and radio without a picture. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const press = (page: Page, name: string) =>
  // Drawing in software keeps the page too busy for a real pointer to wake hidden controls.
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

/** Everything that only a picture needs. */
const FOR_THE_PICTURE = /assets\/broadcast\/stadium|broadcast\/(ballpark|characters)\//;

test.describe("Radio", { tag: "@desktop-only" }, () => {
  test("downloads and draws no 3D, and takes manager decisions", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      Object.assign(window, { drawing: 0 });
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args) {
        // The check whether 3D could run here asks for a context and gives it straight back.
        if (String(args[0]).startsWith("webgl") && this.isConnected)
          (window as unknown as { drawing: number }).drawing++;
        return original.apply(this, args as Parameters<typeof original>);
      } as typeof original;
    });
    await enter3D(page, { watching: "radio", commentary: "radio" });
    await loadDecision(page);
    await expect(page.getByTestId("radio-screen")).toBeVisible();
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 30_000 });
    await decision.getByRole("button").last().click();
    await expect(decision).toHaveCount(0);
    expect(requests.filter((url) => FOR_THE_PICTURE.test(url))).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { drawing: number }).drawing)).toBe(0);
  });

  test("keeps the game when the picture is turned on and off", async ({ page }) => {
    await enter3D(page, { watching: "radio" });
    await startGameIn3D(page);
    await press(page, "Ways to watch");
    await page.getByTestId("broadcast-watch").getByText("TV", { exact: true }).click();
    await expect(stage(page).locator("canvas:not([hidden])")).toBeVisible({ timeout: 120_000 });
    await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 120_000 });
    await press(page, "Ways to watch");
    await page.getByTestId("broadcast-watch").getByText("Radio").dispatchEvent("click");
    await expect(page.getByTestId("radio-screen")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();
  });
});

const SCREENS = { phone: [390, 844], sideways: [844, 390], desktop: [1280, 800] } as const;
for (const [screen, [width, height]] of Object.entries(SCREENS))
  test.describe(`A seat on ${screen}`, { tag: "@desktop-only" }, () => {
    test.use({ viewport: { width, height } });

    test("can be picked and changed, with the scorebug still there", async ({ page }) => {
      await enter3D(page, { watching: "seat" });
      await startGameIn3D(page);
      await press(page, "Change seat");
      const picker = page.getByTestId("seat-picker");
      await expect(picker.getByRole("combobox", { name: "Section" })).toBeVisible();
      await picker.getByRole("button", { name: "Upper deck" }).dispatchEvent("click");
      await expect(picker.getByRole("button", { name: "Upper deck" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await press(page, "Close ways to watch");
      await press(page, "Big screen");
      await expect(page.getByRole("button", { name: "Big screen" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();
    });
  });
