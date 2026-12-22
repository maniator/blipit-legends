/**
 * Team colors: pick them in the editor, see them in the team list, and keep them after a reload.
 */
import { expect, test } from "@playwright/test";

import { resetAppState } from "../utils/helpers";

test.describe("Team colors", () => {
  test("picked colors and mascot are saved and survive a reload", async ({ page }) => {
    await resetAppState(page);
    await page.getByTestId("home-manage-teams-button").click();
    await page.getByTestId("manage-teams-create-button").click();
    await page.getByTestId("custom-team-regenerate-defaults-button").click();
    await page.getByTestId("custom-team-name-input").fill("Color Testers");

    await page.getByTestId("ct-color-main").getByRole("radio", { name: "Purple" }).check();
    await page.getByTestId("ct-color-accent").getByRole("radio", { name: "Yellow" }).check();
    await page.getByTestId("mascot-picker-toggle").click();
    await page
      .getByTestId("mascot-picker")
      .getByRole("radio", { name: "Fox", exact: true })
      .check();
    await page.getByTestId("custom-team-save-button").click();

    const row = page.getByTestId("custom-team-list-item").filter({ hasText: "Color Testers" });
    const logo = row.getByTestId("team-logo").locator("img");
    await expect(logo).toHaveAttribute("src", /4b2a7b/i, { timeout: 15_000 });

    await page.reload();
    await expect(logo).toHaveAttribute("src", /4b2a7b/i, { timeout: 15_000 });
    await row.getByTestId("custom-team-edit-button").click();
    const main = page.getByTestId("ct-color-main");
    await expect(main.getByRole("radio", { name: "Purple" })).toBeChecked();
    await page.getByTestId("mascot-picker-toggle").click();
    await expect(
      page.getByTestId("mascot-picker").getByRole("radio", { name: "Fox", exact: true }),
    ).toBeChecked();

    // Every swatch stays inside the screen, on phones too.
    const { overflow } = await page
      .getByTestId("manage-teams-editor-shell")
      .evaluate((el) => ({ overflow: el.scrollWidth - el.clientWidth }));
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("explains an unreadable accent and keeps focus on the reset button", async ({ page }) => {
    await resetAppState(page);
    await page.getByTestId("home-manage-teams-button").click();
    await page.getByTestId("manage-teams-create-button").click();

    const accent = page.getByTestId("ct-color-accent");
    await page.getByTestId("ct-color-main").getByRole("radio", { name: "Crimson" }).check();
    await accent.getByRole("radio", { name: "Crimson" }).check();
    await expect(accent.getByRole("status")).toContainText("hard to read");
    await accent.getByRole("radio", { name: "White" }).check();
    await expect(accent.getByRole("status")).toBeEmpty();

    const main = page.getByTestId("ct-color-main");
    await main.getByRole("radio", { name: "Yellow" }).check();
    await expect(main.getByRole("status")).toContainText("road jersey is gray");

    const reset = page.getByTestId("custom-team-colors-reset");
    await reset.press("Enter");
    await expect(reset).toHaveAttribute("aria-disabled", "true");
    await expect(reset).toBeFocused();
  });

  test("shows the uniform beside the swatches on a sideways phone", async ({ page }) => {
    await page.setViewportSize({ width: 852, height: 393 });
    await resetAppState(page);
    await page.getByTestId("home-manage-teams-button").click();
    await page.getByTestId("manage-teams-create-button").click();
    await page.getByTestId("custom-team-colors-reset").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("uniform-road")).toBeInViewport({ ratio: 1 });
  });
});
