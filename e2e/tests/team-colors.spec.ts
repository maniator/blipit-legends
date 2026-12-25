/**
 * Team colors: pick them in the editor, see them in the team list, and keep them after a reload.
 */
import { expect, type Locator, test } from "@playwright/test";

import { drawTeamsWithout3D, openNewTeam, resetAppState } from "../utils/helpers";

/** The drawing itself. The numbers of its clip paths count up with every drawing. */
const drawingIn = async (logo: Locator) =>
  (await logo.getAttribute("src"))?.replace(/mascot-clip-\d+/g, "mascot-clip");

test.describe("Team colors", () => {
  test("picked colors, mascot, jersey and plain caps are saved and survive a reload", async ({
    page,
  }) => {
    await drawTeamsWithout3D(page);
    await resetAppState(page);
    await page.getByTestId("home-manage-teams-button").click();
    await page.getByTestId("manage-teams-create-button").click();
    await page.getByTestId("custom-team-regenerate-defaults-button").click();
    await page.getByTestId("custom-team-name-input").fill("Color Testers");
    await page.getByTestId("team-step-look").click();

    await page.getByTestId("ct-color-main").getByRole("radio", { name: "Purple" }).check();
    await page.getByTestId("ct-color-accent").getByRole("radio", { name: "Yellow" }).check();
    await page.getByTestId("look-tab-mascot").click();
    await page.getByTestId("mascot-picker-toggle").click();
    await page
      .getByTestId("mascot-picker")
      .getByRole("radio", { name: "Fox", exact: true })
      .check();
    const preview = page.getByTestId("team-logo-section").getByTestId("team-logo").first();
    const purpleFox = await drawingIn(preview.locator("img"));
    expect(purpleFox).toContain("svg");
    await page.getByLabel("Wear the logo on caps and sleeves in 3D").uncheck();
    await page.getByTestId("look-tab-jersey").click();
    const front = page.getByTestId("ct-jersey-front");
    const stripes = page.getByTestId("ct-jersey-stripes");
    await expect(front.getByRole("radio", { name: "Short name" })).toBeChecked();
    await front.getByRole("radio", { name: "Big mascot" }).check();
    await stripes.getByRole("radio", { name: "Pinstripes" }).check();
    await page.getByTestId("custom-team-save-button").click();

    const row = page.getByTestId("custom-team-list-item").filter({ hasText: "Color Testers" });
    const logo = row.getByTestId("team-logo").locator("img");
    await expect.poll(() => drawingIn(logo), { timeout: 15_000 }).toBe(purpleFox);

    await page.reload();
    await expect.poll(() => drawingIn(logo), { timeout: 15_000 }).toBe(purpleFox);
    await row.getByTestId("custom-team-edit-button").click();
    await expect(page.getByTestId("team-stage")).toContainText("Show in 3D");
    await page.getByTestId("team-card-look").click();
    const main = page.getByTestId("ct-color-main");
    await expect(main.getByRole("radio", { name: "Purple" })).toBeChecked();
    await page.getByTestId("look-tab-mascot").click();
    await page.getByTestId("mascot-picker-toggle").click();
    await expect(
      page.getByTestId("mascot-picker").getByRole("radio", { name: "Fox", exact: true }),
    ).toBeChecked();
    await expect(page.getByTestId("logo-on-uniforms")).not.toBeChecked();
    await page.getByTestId("look-tab-jersey").click();
    await expect(front.getByRole("radio", { name: "Big mascot" })).toBeChecked();
    await expect(stripes.getByRole("radio", { name: "Pinstripes" })).toBeChecked();

    // Every swatch stays inside the screen, on phones too.
    const { overflow } = await page
      .getByTestId("manage-teams-editor-shell")
      .evaluate((el) => ({ overflow: el.scrollWidth - el.clientWidth }));
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("explains an unreadable accent and keeps focus on the reset button", async ({ page }) => {
    await resetAppState(page);
    await openNewTeam(page);
    await page.getByTestId("team-step-look").click();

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
    await openNewTeam(page);
    await page.getByTestId("team-step-look").click();
    await page.getByTestId("custom-team-colors-reset").scrollIntoViewIfNeeded();
    await expect(page.getByTestId("team-stage")).toBeInViewport({ ratio: 1 });
  });
});
