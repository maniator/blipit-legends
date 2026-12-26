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

    await expect(page.getByText("Day 1 / 28", { exact: true })).toBeVisible({ timeout: 20_000 });
    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByText("Day 2 / 28", { exact: true })).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "Back to leagues" }).click();
    await expect(page.getByTestId("hub-continue-card")).toContainText("Day 2 / 28");
    await expect(page.getByTestId("hub-continue-card")).toContainText("8 teams, 28 games each");
    await page.getByRole("button", { name: "Back to home" }).click();
    await expect(page.getByTestId("home-continue-season-button")).toContainText("Day 2 / 28");
  });

  test("16 teams play in two leagues, with a table for each division", async ({ page }) => {
    await resetAppState(page);
    await page.goto("/leagues/new?mode=allAutogen");
    await page.getByRole("radio", { name: "16 teams" }).check();
    for (let i = 0; i < 4; i++) await page.getByTestId("wizard-next-button").click();
    await page.getByRole("radio", { name: "Nobody, just watch" }).check();
    await page.getByTestId("create-season-button").click();

    await expect(page.getByText("Day 1 / 60", { exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /^(East|West) League$/ })).toHaveCount(2);
    await expect(page.getByRole("table")).toHaveCount(4);

    await page.getByTestId("simulate-day-button").click();
    await expect(page.getByText("Day 2 / 60", { exact: true })).toBeVisible({ timeout: 60_000 });
    // Eight games were played, so eight of the sixteen teams have won one (ties aside).
    const wins = await page.locator("tbody tr td:nth-child(2)").allTextContents();
    const losses = await page.locator("tbody tr td:nth-child(3)").allTextContents();
    expect(wins).toHaveLength(16);
    expect(wins.filter((n) => n === "1").length).toBe(losses.filter((n) => n === "1").length);
    expect(wins).toContain("1");

    await page.getByTestId("season-nav-schedule").click();
    await page.getByRole("button", { name: "Yesterday" }).click();
    await expect(page.getByRole("link", { name: /Open the box score/ })).toHaveCount(8);
  });

  test("the divisions can be set up with the keyboard alone", async ({ page }) => {
    await resetAppState(page);
    await page.goto("/leagues/new?mode=allAutogen");
    await page.getByRole("radio", { name: "16 teams" }).check();
    for (let i = 0; i < 3; i++) await page.getByTestId("wizard-next-button").click();

    const teams = page.locator("button[aria-pressed]");
    await expect(teams).toHaveCount(16);
    const before = await teams.allTextContents();
    await page.getByRole("textbox", { name: "Name of league 1", exact: true }).focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("Coast League");
    // Past the division's name to its first team, then to the first one of the next division.
    for (let i = 0; i < 2; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    for (let i = 0; i < 5; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Space");

    await expect(teams.nth(0)).toHaveText(before[4]);
    await expect(teams.nth(4)).toHaveText(before[0]);
    await expect(teams.nth(4)).toBeFocused();

    await page.getByTestId("wizard-next-button").click();
    await page.getByRole("radio", { name: "Nobody, just watch" }).check();
    await page.getByTestId("create-season-button").click();
    await expect(page.getByRole("heading", { name: "Coast League" })).toBeVisible();
    await expect(page.getByRole("table").first()).toContainText(before[4]);
    await expect(page.getByRole("table").nth(1)).toContainText(before[0]);
  });

  test("16 teams play a whole season, with playoffs in both leagues", async ({ page }) => {
    test.setTimeout(900_000);
    page.on("dialog", (dialog) => void dialog.accept());
    await resetAppState(page);
    await page.goto("/leagues/new?mode=allAutogen");
    await page.getByRole("radio", { name: "16 teams" }).check();
    for (let i = 0; i < 3; i++) await page.getByTestId("wizard-next-button").click();

    // Divisions of the player's own must seed the playoffs as drawn ones do.
    const teams = page.locator("button[aria-pressed]");
    await teams.nth(0).click();
    await teams.nth(12).click();
    await page.getByRole("textbox", { name: "Name of league 1", exact: true }).fill("Coast League");
    await page.getByTestId("wizard-next-button").click();
    await expect(page.getByText("Four teams of each league")).toBeVisible();
    await page.getByRole("radio", { name: "Nobody, just watch" }).check();
    await page.getByTestId("create-season-button").click();

    await page.getByRole("button", { name: "Play to the playoffs" }).click();
    const bracket = page.getByTestId("playoff-bracket");
    await expect(bracket).toBeVisible({ timeout: 500_000 });
    await expect(bracket.getByRole("heading", { name: /^(Coast|West) League$/ })).toHaveCount(2);
    for (const series of ["east-semi1", "east-semi2", "west-semi1", "west-semi2"]) {
      await expect(page.getByTestId(`${series}-card`)).toBeVisible();
    }

    await page.getByTestId("simulate-rest-button").click();
    const champion = page.getByTestId("champion-card");
    await expect(champion).toContainText(/4–[0-3] in the final/, { timeout: 300_000 });
    await expect(page.getByText("Series that are over (6)")).toBeVisible();
  });
});
