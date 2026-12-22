import { expect, test } from "@playwright/test";

import { createAutogenSeason } from "../utils/helpers";

/** Teams are there when they should be, and stay when something still needs them. */
test.describe("Keeping teams", () => {
  // Without resetAppState, which switches the starter teams off.
  test("the first launch shows the starter teams right away, with their players", async ({
    page,
  }) => {
    await page.goto("/teams");
    const teams = page.getByTestId("custom-team-list-item");
    await expect(teams.first()).toBeVisible({ timeout: 15_000 });
    const count = await teams.count();
    expect(count).toBeGreaterThan(1);
    await expect(teams.getByText(/^9 batters/)).toHaveCount(count);
  });

  test(
    "a team of the active season can't be deleted, and the page says why",
    { tag: "@league" },
    async ({ page }) => {
      await createAutogenSeason(page);
      await page.goto("/teams");
      const teams = page.getByTestId("custom-team-list-item");
      await expect(teams).toHaveCount(8, { timeout: 15_000 });

      page.on("dialog", (dialog) => dialog.accept());
      await teams.last().getByTestId("custom-team-delete-button").click();

      const reason = teams.last().getByTestId("delete-team-error");
      await expect(reason).toContainText("playing in a league right now");
      await expect(reason).toBeInViewport();
      await expect(teams).toHaveCount(8);
    },
  );
});
