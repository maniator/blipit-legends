/** The points a player can spend on stats, in the team editor. */
import { expect, type Page, test } from "@playwright/test";

import { openPlayer, openWholeNewTeam, pressSave, resetAppState, saveTeam } from "../utils/helpers";

/** Spends far more points on the player who is open than the limit allows. */
const maxOut = async (page: Page) => {
  await page.getByTestId("player-tab-ratings").click();
  for (const stat of ["Contact", "Power", "Speed"])
    await page.getByRole("slider", { name: stat }).fill("100");
};

test.beforeEach(async ({ page }) => {
  await resetAppState(page);
});

test("a generated team is inside the limit and can be saved", async ({ page }) => {
  await openWholeNewTeam(page, "Cap Compliant Team");
  await saveTeam(page);
  await expect(page.getByTestId("custom-team-list")).toContainText("Cap Compliant Team");
});

test("hitters and pitchers show their own stats and what they add up to", async ({ page }) => {
  await openWholeNewTeam(page);
  const hitter = await openPlayer(page);
  await page.getByTestId("player-tab-ratings").click();
  await expect(hitter.getByText(/Total:/)).toBeVisible();
  await expect(hitter.getByText("Contact")).toBeVisible();
  await expect(hitter.getByText("Velocity")).toBeHidden();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByTestId("team-editor-back").click();
  const pitcher = await openPlayer(page, { section: "pitchers" });
  await page.getByTestId("player-tab-ratings").click();
  await expect(pitcher.getByText(/Total:/)).toBeVisible();
  await expect(pitcher.getByText("Velocity")).toBeVisible();
  await expect(pitcher.getByText("Contact")).toBeHidden();
});

test("a player over the limit blocks the save, by name, and the message opens them", async ({
  page,
}) => {
  await openWholeNewTeam(page, "Over Cap Team");
  await openPlayer(page);
  await page.getByTestId("custom-team-player-name-input").fill("Homer Simpson");
  await maxOut(page);
  await pressSave(page);

  const problems = page.getByTestId("custom-team-editor-error-summary");
  await expect(problems).toBeFocused();
  await expect(problems).toContainText(/over the stat cap/i);
  await expect(problems).toContainText(/\d+ \/ 180/);
  await problems.getByRole("button", { name: /Homer Simpson/ }).click();
  await expect(page.getByRole("heading", { name: "Homer Simpson" })).toBeVisible();
  await expect(page.getByTestId("player-tab-ratings")).toHaveAttribute("aria-selected", "true");
});
