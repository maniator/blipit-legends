import { expect, test } from "@playwright/test";

import { resetAppState } from "../utils/helpers";

test.describe("Season sizes", { tag: "@league" }, () => {
  test("a longer season counts its own days on every page", async ({ page }) => {
    await resetAppState(page);
    await page.goto("/leagues/new?mode=allAutogen");
    await page.getByRole("radio", { name: "28 games" }).check();
    for (let i = 0; i < 3; i++) await page.getByTestId("wizard-next-button").click();
    await page.getByRole("radio", { name: "Nobody, just watch" }).check();
    await page.getByTestId("create-season-button").click();

    await expect(page.getByText("Day 1 / 28", { exact: true })).toBeVisible();
    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByText("Day 2 / 28", { exact: true })).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Back to leagues" }).click();
    await expect(page.getByTestId("hub-continue-card")).toContainText("Day 2 / 28");
    await expect(page.getByTestId("hub-continue-card")).toContainText("8 teams, 28 games each");
    await page.getByRole("button", { name: "Back to home" }).click();
    await expect(page.getByText(/day 2 \/ 28/)).toBeVisible();
  });
});
