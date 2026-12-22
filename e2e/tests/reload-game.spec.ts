import { expect, type Page, test } from "@playwright/test";

import { decisionPanel, loadScenario, openIn, type View } from "../utils/broadcastManager";
import { createMixedManagedSeason, resetAppState, startGameViaPlayBall } from "../utils/helpers";

/** Where the page keeps the game when it goes away: a league game in one place, others in another. */
const KEPT = `(() => {
  const kept = JSON.parse(
    sessionStorage.getItem("gameLeft") ?? localStorage.getItem("seasonGameInProgress") ?? "null",
  );
  return kept && { snapshot: kept.stateSnapshot, setup: kept.setup };
})()`;

type Kept = { snapshot: { state: { pitchKey: number } }; setup: { strategy: string } } | null;

/** The game as it stands, after asking the page to keep it now. */
const gameNow = (page: Page): Promise<Kept> =>
  page.evaluate(`window.dispatchEvent(new Event("pagehide")); ${KEPT}`);

const pitchNow = async (page: Page) => (await gameNow(page))?.snapshot.state.pitchKey ?? -1;

/** After the first page, no pitch is thrown for a minute, so that the game stands still. */
const standStillAfterReload = (page: Page) =>
  page.addInitScript(`
    window.keptByLastPage = ${KEPT};
    if (window.keptByLastPage) localStorage.setItem("speed", "60000");
  `);

/** Reloads, and expects the very same game: count, runners, lineups, stats, luck and settings. */
const expectSameGameAfterReload = async (page: Page) => {
  await page.reload();
  const before = await page.evaluate<Kept>("window.keptByLastPage");
  expect(before).not.toBeNull();
  await expect(
    page.getByTestId("scoreboard").or(page.getByTestId("broadcast-scorebug")),
  ).toBeVisible({ timeout: 90_000 });
  await expect.poll(() => gameNow(page), { timeout: 30_000 }).toEqual(before);
  return before!;
};

/** Reloading, as the notice of a new version asks for, never sends a game back. */
test.describe("Reloading a game", () => {
  test("an exhibition game goes on from the same pitch, with the strategy just chosen", async ({
    page,
  }) => {
    await standStillAfterReload(page);
    await resetAppState(page);
    await startGameViaPlayBall(page, { seed: "reload1", managedTeam: "0" });
    await page.getByTestId("manager-mode-toggle").uncheck();
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(8);

    const { setup } = await expectSameGameAfterReload(page);
    expect(setup).toMatchObject({ managerMode: false });
  });

  test("a league game goes on from the same pitch", async ({ page }) => {
    await standStillAfterReload(page);
    await resetAppState(page);
    await createMixedManagedSeason(page);
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(8);

    await expectSameGameAfterReload(page);
  });

  for (const view of ["classic", "broadcast"] satisfies View[]) {
    test(`an answered decision stays answered (${view})`, async ({ page }) => {
      if (view === "broadcast") test.setTimeout(300_000);
      await openIn(page, view);
      await standStillAfterReload(page);
      await loadScenario(page);
      await expect(decisionPanel(page)).toBeVisible({ timeout: 30_000 });
      const asked = await pitchNow(page);
      await decisionPanel(page).getByRole("button", { name: /skip$/i }).click();
      await expect.poll(() => pitchNow(page), { timeout: 60_000 }).toBeGreaterThan(asked);

      await expectSameGameAfterReload(page);
    });

    test(`a waiting decision is asked again (${view})`, async ({ page }) => {
      if (view === "broadcast") test.setTimeout(300_000);
      await openIn(page, view);
      await standStillAfterReload(page);
      await loadScenario(page);
      await expect(decisionPanel(page)).toBeVisible({ timeout: 30_000 });

      await expectSameGameAfterReload(page);
      await expect(decisionPanel(page)).toBeVisible({ timeout: 30_000 });
    });
  }
});
