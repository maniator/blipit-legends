/**
 * End-to-end tests for League Mode v1.
 *
 * All tests are tagged with @league and focus on navigation and page-load
 * verification only — no full season creation flows that require many form steps.
 *
 * Routes under test:
 *   /leagues             → LeaguesHubPage
 *   /leagues/new         → LeagueSetupWizard
 */

import { expect, test } from "@playwright/test";

import { createAutogenSeason, playPlayoffs, resetAppState } from "../utils/helpers";

test.describe("League Mode", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  // ---------------------------------------------------------------------------
  // 1. Home screen — league teaser section is always visible
  // ---------------------------------------------------------------------------

  test("home screen shows the league play teaser section", { tag: "@league" }, async ({ page }) => {
    await expect(page.getByTestId("league-play-teaser")).toBeVisible({ timeout: 15_000 });
  });

  // ---------------------------------------------------------------------------
  // 2. Home → /leagues navigation via "Start a League" button
  // ---------------------------------------------------------------------------

  test(
    "clicking Start a League on the home screen navigates to /leagues",
    { tag: "@league" },
    async ({ page }) => {
      const browseBtn = page.getByTestId("home-browse-leagues-button");
      await expect(browseBtn).toBeVisible({ timeout: 15_000 });
      await browseBtn.click();

      await expect(page).toHaveURL(/\/leagues$/, { timeout: 15_000 });
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 3. Leagues hub — empty state (fresh app, no seasons, no custom teams)
  // ---------------------------------------------------------------------------

  test(
    "leagues hub shows an empty-state CTA on a fresh app with no seasons",
    { tag: "@league" },
    async ({ page }) => {
      await page.goto("/leagues");

      // The hub container must always be present after loading.
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });

      // In the empty state (no seasons, no custom teams) the page shows two CTAs:
      // one to build the first team and one to start an all-autogen season.
      await expect(page.getByTestId("hub-build-first-team")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId("hub-start-autogen")).toBeVisible({ timeout: 10_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 4. Leagues hub — "Start a league with generated teams" navigates to wizard
  // ---------------------------------------------------------------------------

  test(
    "clicking Start a league with generated teams navigates to /leagues/new",
    { tag: "@league" },
    async ({ page }) => {
      await page.goto("/leagues");
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });

      await page.getByTestId("hub-start-autogen").click();

      await expect(page).toHaveURL(/\/leagues\/new/, { timeout: 15_000 });
      // Wizard wraps content in a <dialog> — check for step navigation instead of outer div.
      await expect(page.getByRole("button", { name: /next →/i })).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 5. Setup wizard loads at /leagues/new
  // ---------------------------------------------------------------------------

  test(
    "navigating to /leagues/new shows the league setup wizard",
    { tag: "@league" },
    async ({ page }) => {
      await page.goto("/leagues/new");

      // The wizard wraps its content in a <dialog> (ModalShell). Check for visible
      // step content ("Format & Length" is step 1) rather than the outer wrapper div,
      // which Playwright considers hidden while the dialog element is not yet opened.
      await expect(page.getByRole("button", { name: /next →/i })).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 6. Setup wizard can be dismissed — close button returns to leagues hub
  // ---------------------------------------------------------------------------

  test(
    "closing the setup wizard navigates back to /leagues",
    { tag: "@league" },
    async ({ page }) => {
      // Arrive at the wizard from the hub so the history stack has /leagues in it.
      await page.goto("/leagues");
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });

      await page.getByTestId("hub-start-autogen").click();
      // Wait for the wizard step navigation to appear (the dialog opens asynchronously).
      await expect(page.getByRole("button", { name: /next →/i })).toBeVisible({ timeout: 15_000 });

      // The ModalShell renders a close button with aria-label="Close dialog".
      const closeBtn = page.getByRole("button", { name: /close dialog/i });
      await expect(closeBtn).toBeVisible({ timeout: 10_000 });
      await closeBtn.click();

      // After closing, the browser should navigate back to the leagues hub.
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 7. Direct URL navigation — /leagues renders the hub
  // ---------------------------------------------------------------------------

  test(
    "navigating directly to /leagues renders the leagues hub page",
    { tag: "@league" },
    async ({ page }) => {
      await page.goto("/leagues");

      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // 8. Leagues hub back button returns to the home screen
  // ---------------------------------------------------------------------------

  test(
    "back button on the leagues hub navigates back to the home screen",
    { tag: "@league" },
    async ({ page }) => {
      // Build the history stack: home → /leagues.
      await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
      const browseBtn = page.getByTestId("home-browse-leagues-button");
      await browseBtn.click();
      await expect(page.getByTestId("leagues-hub")).toBeVisible({ timeout: 15_000 });

      // The hub always renders a "← Back" button.
      const backBtn = page.getByRole("button", { name: /back to home/i });
      await expect(backBtn).toBeVisible({ timeout: 10_000 });
      await backBtn.click();

      await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    },
  );

  // ---------------------------------------------------------------------------
  // A finished season is worth coming back to
  // ---------------------------------------------------------------------------

  test(
    "after the last game, the leagues page celebrates the champion and starts the next season",
    { tag: ["@league", "@desktop-only"] },
    async ({ page }) => {
      test.setTimeout(180_000);
      await createAutogenSeason(page);
      for (let day = 1; day <= 14; day++) {
        await page.getByTestId("simulate-day-button").click();
        await expect(
          day < 14 ? page.getByText(`Day ${day + 1} / 14`) : page.getByTestId("final-card"),
        ).toBeVisible({ timeout: 30_000 });
      }
      await playPlayoffs(page);

      await page.goto("/leagues");
      await expect(page.getByTestId("champion-card")).toBeVisible({ timeout: 15_000 });
      await expect(page.getByTestId("champion-banners").getByRole("link")).toHaveCount(1);

      // The app's own white must not win from the color that reads on the team's.
      const colors = await page
        .getByTestId("champion-card")
        .evaluate((card) =>
          [card, ...card.querySelectorAll("h2, p")].map((text) => getComputedStyle(text).color),
        );
      expect(new Set(colors).size).toBe(1);

      const biggestWin = page.getByTestId("best-game-biggest-win");
      await biggestWin.scrollIntoViewIfNeeded();
      const leftAt = (await biggestWin.boundingBox())!.y;
      await biggestWin.click();
      await expect(page.getByTestId("season-game")).toBeVisible();
      await page.getByRole("button", { name: "Back to leagues" }).click();
      await expect
        .poll(async () => Math.abs((await biggestWin.boundingBox())!.y - leftAt))
        .toBeLessThan(5);

      await page.getByTestId("leader-hr").click();
      await expect(page.getByTestId("season-player")).toBeVisible();
      await page.getByRole("button", { name: "Back to Leagues" }).click();

      await page.getByTestId("next-champion-banner").click();
      await expect(page.getByTestId("simulate-day-button")).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Day 1 / 14")).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toContainText("2");
    },
  );

  // ---------------------------------------------------------------------------
  // 9. Season team page: every player's stats
  // ---------------------------------------------------------------------------

  test(
    "a tap on any player of a league team opens their season stats, and Back returns",
    { tag: "@league" },
    async ({ page }) => {
      await createAutogenSeason(page);
      await page.getByTestId("simulate-day-button").click();
      await expect(page.getByText("Day 2 / 14")).toBeVisible({ timeout: 30_000 });
      await page.getByTitle("View team").first().click();
      const teamPage = page.getByTestId("season-team");
      await expect(teamPage).toBeVisible();
      const teamAddress = page.url();

      // The rows are close together for a mouse, and tall enough for a thumb on a touch screen.
      const mouse = await page.evaluate(() => matchMedia("(hover: hover)").matches);
      const players = teamPage.getByRole("listitem").getByRole("link");
      await expect(players.first()).toBeVisible();
      const results = teamPage.getByRole("table", { name: "Game results" }).getByRole("row");
      await expect(results).toHaveCount(2);
      for (const row of [...(await players.all()), results.last()]) {
        const { height = 0 } = (await row.boundingBox()) ?? {};
        expect(height).toBeGreaterThanOrEqual(mouse ? 24 : 43);
        if (mouse) expect(height).toBeLessThanOrEqual(32);
      }

      const playerPage = page.getByTestId("season-player");
      // The first hitter played on the first day; a team's last reliever may not have.
      await page.getByRole("list", { name: "Starting lineup" }).getByRole("link").first().click();
      const card = playerPage.getByRole("table", { name: "Batting by season" });
      await expect(card.getByRole("button", { name: /Season 1/ })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await card.getByRole("button", { name: "Career" }).click();
      await expect(playerPage.getByRole("status")).toContainText("League games: 1 game");
      await playerPage.getByRole("button", { name: "Next player" }).click();
      await page.goBack();
      await expect(page).toHaveURL(teamAddress);

      for (const list of ["Bench players", "Pitcher availability"]) {
        const link = page.getByRole("list", { name: list }).getByRole("link").last();
        await link.click();
        await expect(playerPage.getByRole("heading", { level: 1 })).toBeVisible();
        await playerPage.getByRole("button", { name: /^Back to/ }).click();
        await expect(page).toHaveURL(teamAddress);
      }
    },
  );
});
