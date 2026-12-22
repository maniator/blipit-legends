import { expect, test } from "@playwright/test";

import { resetAppState } from "../utils/helpers";

// Not tagged @league: those run in Chrome only, and it was Safari that shrank this window.
test("the season setup shows its choices, and doesn't shrink to a strip", async ({ page }) => {
  await resetAppState(page);
  await page.goto("/leagues/new?mode=allAutogen");
  await page.getByRole("radio", { name: "16 teams" }).check();
  for (let i = 0; i < 3; i++) await page.getByTestId("wizard-next-button").click();

  await expect(page.locator("button[aria-pressed]")).toHaveCount(16);
  const dialog = await page.getByRole("dialog").boundingBox();
  const screen = page.viewportSize();
  expect(dialog?.height).toBeGreaterThan(Math.min(screen?.height ?? 0, 820) * 0.7);
});
