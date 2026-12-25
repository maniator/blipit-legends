import { expect, type Page, test } from "@playwright/test";

import { enter3D, loadDecision, resetAppState, SOFTWARE_3D } from "../utils/helpers";

/** Colors picked in the team editor, on the 3D players and in a 3D game. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const pick = (page: Page, group: "main" | "accent", name: string) =>
  page.getByTestId(`ct-color-${group}`).getByRole("radio", { name }).check();

const saveColors = async (page: Page, team: string, main: string, accent: string) => {
  const row = page.getByTestId("custom-team-list-item").filter({ hasText: team });
  await row.getByTestId("custom-team-edit-button").click();
  await page.getByTestId("team-card-look").click();
  await pick(page, "main", main);
  await pick(page, "accent", accent);
  await page.getByTestId("custom-team-save-button").click();
  await expect(row).toBeVisible();
};

test("the score box of a 3D game shows the picked colors @desktop-only", async ({ page }) => {
  await enter3D(page);
  await loadDecision(page, undefined, {
    editState: (state) => {
      state.teams = ["ct_vis_visitors", "ct_vis_locals"];
      state.teamLabels = ["Visitors", "Locals"];
    },
    prepareTeams: async () => {
      await page.getByTestId("home-manage-teams-button").click();
      await saveColors(page, "Locals", "Purple", "Yellow");
      await saveColors(page, "Visitors", "White", "Navy");
      await page.goto("/");
    },
  });
  const home = page.getByTestId("broadcast-scorebug").getByTitle("Locals");
  await expect(home).toHaveCSS("background-color", "rgb(75, 42, 123)");
  await expect(home.getByText("LOC")).toHaveCSS("color", "rgb(255, 255, 255)");
  // Dark letters on a light team, or nobody could read them.
  const away = page.getByTestId("broadcast-scorebug").getByTitle("Visitors");
  await expect(away.getByText("VIS")).toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(away.getByTestId("bug-score-0")).toHaveCSS("color", "rgb(0, 0, 0)");
});

test("the editor shows the uniforms on 3D players @desktop-only", async ({ page }) => {
  await resetAppState(page);
  await page.goto("/teams/new");
  await page.getByTestId("team-step-look").click();
  await pick(page, "main", "Purple");
  const model = page.getByTestId("uniform-model");
  await expect(model).toHaveAttribute("data-ready", "true", { timeout: 120_000 });

  const picture = async () => (await model.screenshot()).toString("base64");
  const front = await picture();
  await page.getByRole("button", { name: "Turn right" }).click();
  await expect.poll(picture).not.toBe(front);
  const back = await picture();
  await pick(page, "main", "Red");
  await expect.poll(picture).not.toBe(back);

  // Every player is shown the same way, one at a time.
  await page.getByTestId("team-step-players").click();
  await page.getByTestId("custom-team-fill-roster-button").click();
  await page.getByTestId("custom-team-open-player").first().click();
  await expect(model).toHaveAttribute("data-ready", "true", { timeout: 120_000 });
  const one = await picture();
  await page.getByTestId("next-player").click();
  await expect.poll(picture, { timeout: 60_000 }).not.toBe(one);
});
