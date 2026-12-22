/** A whole season on the season page: fourteen days, and then the final for the title. */
import { expect, test } from "@playwright/test";

import { createAutogenSeason, playFinal } from "../utils/helpers";

const DAYS = 14;

test("a season ends in a final that crowns its champion", { tag: "@league" }, async ({ page }) => {
  test.setTimeout(240_000);
  await createAutogenSeason(page);

  const simulateDay = page.getByTestId("simulate-day-button");
  for (let day = 2; day <= DAYS; day++) {
    await simulateDay.click();
    await expect(page.getByText(`Day ${day} / ${DAYS}`)).toBeVisible({ timeout: 30_000 });
    await expect(simulateDay).toBeEnabled({ timeout: 30_000 });
  }
  await simulateDay.click();

  const final = page.getByTestId("final-card");
  await expect(final).toBeVisible({ timeout: 30_000 });
  await expect(simulateDay).toBeHidden();
  await expect(final.getByText(/The first to win two games takes the title/)).toBeVisible();

  await playFinal(page);
  await expect(final.getByRole("status")).toHaveText(/won it 2–[01]\./);
  await expect(final.getByTestId("final-mvp")).toBeVisible();

  await final.getByRole("link", { name: /^Game 1:/ }).click();
  await expect(page.getByText(/League final, game 1/)).toBeVisible();
});
