import { expect, test } from "@playwright/test";

import { startPausedGame } from "./broadcast-test-helpers";

test.use({ serviceWorkers: "block" });

test("edits spoken names by keyboard without sideways scrolling in Stadium audio", async ({
  page,
}) => {
  await startPausedGame(page);
  const panel = page.getByLabel("Game viewing mode", { exact: true });
  const toggle = panel.getByText("Stadium audio", { exact: true });
  await toggle.press("Enter");
  const settings = toggle.locator("..").locator(":scope > div");
  await panel.getByText("Name pronunciation", { exact: true }).press("Space");
  const name = panel.getByLabel("Player or team name");
  const reading = panel.getByLabel("Say it as");
  await name.fill("José Peña");
  await reading.fill("Ho-zay Pen-ya");
  await expect(panel.getByRole("button", { name: "Try name" })).toBeDisabled();
  await panel.getByRole("button", { name: "Save name" }).press("Enter");
  await expect(panel.getByText("Pronunciation saved.")).toBeVisible();
  await expect(settings).toBeVisible();
  expect(await settings.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await panel.getByLabel("Saved pronunciations").selectOption("");
  await expect(reading).toHaveValue("");
  await panel.getByLabel("Saved pronunciations").selectOption("José Peña");
  await expect(reading).toHaveValue("Ho-zay Pen-ya");
  await panel.getByRole("button", { name: "Remove name" }).press("Enter");
  await expect(panel.getByLabel("Saved pronunciations")).toHaveCount(0);
  await reading.press("Escape");
  await expect(toggle).toBeFocused();
  await expect(settings).toBeHidden();
});
