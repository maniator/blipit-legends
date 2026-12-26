import { expect, type Page, test } from "@playwright/test";

import { decisionPanel, loadScenario, openIn, type View } from "../utils/broadcastManager";
import { createMixedManagedSeason, resetAppState, startGameViaPlayBall } from "../utils/helpers";

/** Where the page keeps the game when it goes away: a league game in one place, others in another. */
const KEPT = `(() => {
  const kept = JSON.parse(
    sessionStorage.getItem("gameLeft") ?? localStorage.getItem("seasonGameInProgress:" + localStorage.getItem("seasonGameWasLast")) ?? "null",
  );
  return kept && { snapshot: kept.stateSnapshot, setup: kept.setup };
})()`;

type Kept = {
  snapshot: { state: { pitchKey: number; inning: number; atBat: 0 | 1 } };
  setup: { strategy: string };
} | null;

/** The game as it stands, after asking the page to keep it now. */
const gameNow = (page: Page): Promise<Kept> =>
  page.evaluate(`window.dispatchEvent(new Event("pagehide")); ${KEPT}`);

const pitchNow = async (page: Page) => (await gameNow(page))?.snapshot.state.pitchKey ?? -1;

/** Milliseconds before the next pitch at the slowest speed in Classic, and in 3D. */
const SLOW = 1200;
const IN_3D = 60;

/** After the first page, the next pitch is never thrown, so that the game stands still. */
const standStillAfterReload = (page: Page) =>
  page.addInitScript(`
    window.keptByLastPage = ${KEPT};
    if (window.keptByLastPage) {
      localStorage.setItem("speed", "${SLOW}");
      const { setTimeout } = window;
      window.setTimeout = (run, delay, ...rest) =>
        delay === ${SLOW} || delay === ${IN_3D} ? 0 : setTimeout(run, delay, ...rest);
    }
  `);

/** Reloads, and expects the very same game: count, runners, lineups, stats, luck and settings. */
const expectSameGameAfterReload = async (
  page: Page,
  reload: () => Promise<unknown> = () => page.reload(),
) => {
  await Promise.all([page.waitForEvent("load"), reload()]);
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

  test("the notice of a new version waits for the end of the half-inning", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "150"));
    await resetAppState(page);
    await startGameViaPlayBall(page, { seed: "reload2" });
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(1);
    const half = async () => {
      const { inning, atBat } = (await gameNow(page))!.snapshot.state;
      return `${inning}:${atBat}`;
    };

    await page.goto("/game?_sw_update=1");
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(1);
    const opened = await half();
    await expect(page.getByTestId("update-banner")).toBeVisible({ timeout: 60_000 });
    expect(await half()).not.toBe(opened);
    await expect(page.getByTestId("update-banner")).toContainText("goes on from the same pitch");
  });

  test("Update now goes on from the same pitch", async ({ page }) => {
    await standStillAfterReload(page);
    await resetAppState(page);
    // The player put it off, and comes back to it with the button in the game's controls.
    await page.goto("/?_sw_update=1");
    await page.getByRole("button", { name: "Later" }).click();
    await startGameViaPlayBall(page, { seed: "reload3" });
    await expect.poll(() => pitchNow(page), { timeout: 30_000 }).toBeGreaterThan(8);
    await page.evaluate(() => history.replaceState(history.state, "", "/game?_sw_update=1"));
    await expectSameGameAfterReload(page);
    await page.getByTestId("update-button").click();
    await expectSameGameAfterReload(page, () =>
      page.getByRole("button", { name: "Update now" }).click(),
    );
  });

  test("a closed notice leaves an Update button on every page", async ({ page }) => {
    await resetAppState(page);
    await page.goto("/?_sw_update=1");
    const notice = page.getByTestId("update-banner");
    const button = page.getByTestId("update-button");
    await expect(notice).toBeVisible({ timeout: 30_000 });
    await expect(button).toHaveCount(0);

    // The bottom of the page can still be reached while the notice is there.
    await page.getByTestId("home-version").scrollIntoViewIfNeeded();
    await page.getByRole("button", { name: "Later" }).click();
    await expect(notice).toHaveCount(0);
    await expect(button).toBeFocused();

    for (const path of ["/", "/teams", "/saves", "/leagues", "/exhibition/new"]) {
      await page.goto(`${path}?_sw_update=1`);
      await expect(button).toBeVisible({ timeout: 30_000 });
      await expect(button).toHaveCount(1);
      await button.click({ trial: true });
      await expect(notice).toHaveCount(0);
      expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await button.click();
    await expect(notice).toBeVisible();
    await expect(page.getByRole("button", { name: "Update now" })).toBeFocused();
  });

  test("the notice of a new version steps aside for a decision", async ({ page }) => {
    await openIn(page, "classic");
    await loadScenario(page);
    await expect(decisionPanel(page)).toBeVisible({ timeout: 30_000 });
    await gameNow(page);
    await page.goto("/game?_sw_update=1");
    const skip = decisionPanel(page).getByRole("button", { name: /skip$/i });
    await expect(skip).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("update-banner")).toHaveCount(0);
    await skip.click();
  });
});
