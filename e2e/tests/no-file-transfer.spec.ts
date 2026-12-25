import { expect, type Page, test } from "@playwright/test";

import {
  editTeam,
  openRoster,
  openSavesModal,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

/** Import and export were taken out on purpose: nothing may bring them back unnoticed. */
async function expectNoFileTransfer(page: Page): Promise<void> {
  await expect(page.locator('input[type="file"]')).toHaveCount(0);
  await expect(page.locator("a[download]")).toHaveCount(0);
  for (const role of ["button", "link", "textbox"] as const)
    await expect(page.getByRole(role, { name: /import|export|json|paste/i })).toHaveCount(0);
}

test("no screen offers to import or export games, teams, players or history", async ({ page }) => {
  await startGameViaPlayBall(page, { seed: "no-files" });
  await waitForLogLines(page, 3);
  await openSavesModal(page);
  await expect(page.getByTestId("load-save-button").first()).toBeVisible();
  await expectNoFileTransfer(page);

  await page.goto("/saves");
  await expect(page.getByTestId("load-save-button").first()).toBeVisible();
  await expectNoFileTransfer(page);

  await page.goto("/stats");
  await expect(page.getByTestId("career-stats-page")).toBeVisible();
  await expectNoFileTransfer(page);

  await page.goto("/teams");
  await expect(page.getByTestId("custom-team-edit-button").first()).toBeVisible();
  await expectNoFileTransfer(page);

  await editTeam(page, "Visitors");
  await expectNoFileTransfer(page);
  const lineup = await openRoster(page);
  await expectNoFileTransfer(page);

  // A player had an export button of its own.
  await lineup
    .getByRole("button", { name: /Away Player 1 / })
    .last()
    .click();
  await expect(page.getByTestId("custom-team-player-done")).toBeVisible({ timeout: 15_000 });
  await expectNoFileTransfer(page);
});
