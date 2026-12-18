import { expect, test } from "@playwright/test";

import { importTeamsFixture } from "../utils/helpers";

test.describe("Mobile team editor", { tag: "@mobile-only" }, () => {
  test("team import and editable roster controls fit a narrow touch screen", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await importTeamsFixture(page, "pr-regression-teams.json", { returnHome: false });
    await page.getByTestId("import-teams-paste-textarea").fill("{bad json");
    await page.getByTestId("import-teams-paste-button").tap();
    await expect(page.getByTestId("import-teams-error")).toHaveRole("alert");
    for (const id of [
      "export-all-teams-button",
      "import-teams-button",
      "import-teams-paste-button",
    ]) {
      const button = page.getByTestId(id);
      await expect(button).toBeVisible();
      expect((await button.boundingBox())!.height, id).toBeGreaterThanOrEqual(44);
    }
    await page.getByTestId("manage-teams-create-button").tap();
    await page.getByTestId("custom-team-regenerate-defaults-button").tap();
    const handle = page.getByRole("button", { name: /^Drag .* to reorder$/ }).first();
    const player = page.getByRole("textbox", { name: "Player name", exact: true }).first();
    const stamina = page.getByRole("slider", { name: "Stamina", exact: true }).first();
    for (const control of [
      handle,
      player,
      stamina,
      page.getByTestId("export-player-button").first(),
      page.getByRole("button", { name: "Remove player" }).first(),
      page.getByTestId("custom-team-player-position-select").first(),
      page.getByTestId("custom-team-player-handedness-select").first(),
      page.getByTestId("custom-team-add-lineup-player-button"),
    ]) {
      await expect(control).toBeVisible();
      const box = (await control.boundingBox())!;
      expect(box.height, String(control)).toBeGreaterThanOrEqual(44);
      expect(box.width, String(control)).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width, String(control)).toBeLessThanOrEqual(320);
    }
    await handle.press("Space");
    await handle.press("Escape");
    await player.fill("Ada Rivera");
    await expect(handle).toHaveAccessibleName("Drag Ada Rivera to reorder");
    const start = Number(await stamina.inputValue());
    await stamina.press(start === 100 ? "ArrowLeft" : "ArrowRight");
    await expect(stamina).toHaveValue(String(start === 100 ? 99 : start + 1));
    const shell = page.getByTestId("manage-teams-editor-shell");
    expect(await shell.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
});
