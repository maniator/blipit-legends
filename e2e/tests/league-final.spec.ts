/** A whole season on the season page: fourteen days, and then the final for the title. */
import { expect, type Page, test } from "@playwright/test";

import { createAutogenSeason, playPlayoffs, resetAppState } from "../utils/helpers";

const DAYS = 14;

async function playRegularSeason(page: Page): Promise<void> {
  const simulateDay = page.getByTestId("simulate-day-button");
  for (let day = 2; day <= DAYS; day++) {
    await simulateDay.click();
    await expect(page.getByText(`Day ${day} / ${DAYS}`)).toBeVisible({ timeout: 30_000 });
    await expect(simulateDay).toBeEnabled({ timeout: 30_000 });
  }
  await simulateDay.click();
}

test("a season ends in a final that crowns its champion", { tag: "@league" }, async ({ page }) => {
  test.setTimeout(240_000);
  await createAutogenSeason(page);

  await playRegularSeason(page);

  const final = page.getByTestId("final-card");
  await expect(final).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("simulate-day-button")).toBeHidden();
  await expect(final.getByText(/The first to win two games takes the title/)).toBeVisible();

  await playPlayoffs(page);
  await expect(final.getByRole("status")).toHaveText(/won it 2–[01]\./);
  await expect(final.getByTestId("final-mvp")).toBeVisible();

  await final.getByRole("link", { name: /^Game 1:/ }).click();
  await expect(page.getByText(/The final, game 1/)).toBeVisible();
});

test("four teams play semifinals and a final", { tag: "@league" }, async ({ page }) => {
  test.setTimeout(300_000);
  await resetAppState(page);
  await page.goto("/leagues/new?mode=allAutogen");
  await page.getByRole("radio", { name: "Four-team playoffs" }).check();
  for (let i = 0; i < 3; i++) await page.getByTestId("wizard-next-button").click();
  await expect(page.getByText("Four-team playoffs")).toBeVisible();
  await page.getByRole("radio", { name: "Nobody, just watch" }).check();
  await page.getByTestId("create-season-button").click();
  await playRegularSeason(page);

  const bracket = page.getByTestId("playoffs-card");
  await expect(bracket).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId("semi1-card")).toBeVisible();
  await expect(page.getByTestId("semi2-card")).toBeVisible();
  await expect(page.getByTestId("final-card")).toBeHidden();

  await playPlayoffs(page, { mostGames: 11 });
  await expect(page.getByTestId("final-card").getByRole("status")).toHaveText(/won it 3–[012]\./);
  await expect(page.getByTestId("champion-card")).toContainText(/3–[012] in the final/);
  await expect(bracket).toBeVisible();
});
