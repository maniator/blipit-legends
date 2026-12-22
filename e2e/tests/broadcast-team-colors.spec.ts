import { expect, type Page, test } from "@playwright/test";

import { enter3D, loadDecision, resetAppState, SOFTWARE_3D } from "../utils/helpers";

/** Colors picked in the team editor, on the 3D players and in a 3D game. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const pick = (page: Page, group: "main" | "accent", name: string) =>
  page.getByTestId(`ct-color-${group}`).getByRole("radio", { name }).check();

test("a 3D game shows the picked colors @desktop-only", async ({ page }) => {
  await enter3D(page);
  await loadDecision(page, undefined, {
    editState: (state) => {
      state.teams = ["ct_vis_visitors", "ct_vis_locals"];
      state.teamLabels = ["Visitors", "Locals"];
    },
    prepareTeams: async () => {
      await page.getByTestId("home-manage-teams-button").click();
      const row = page.getByTestId("custom-team-list-item").filter({ hasText: "Locals" });
      await row.getByTestId("custom-team-edit-button").click();
      await pick(page, "main", "Purple");
      await pick(page, "accent", "Yellow");
      await page.getByTestId("custom-team-save-button").click();
      await expect(row.getByTestId("team-color-chip")).toHaveAttribute(
        "data-colors",
        "#4b2a7b #ffd700",
      );
      await page.goto("/");
    },
  });
  const home = page.getByTestId("broadcast-scorebug").getByTitle("Locals");
  await expect(home).toHaveCSS("background-color", "rgb(75, 42, 123)");
  await expect(home).toContainText("LOC");
});

test("the editor shows the uniforms on 3D players @desktop-only", async ({ page }) => {
  await resetAppState(page);
  await page.goto("/teams/new");
  await pick(page, "main", "Purple");
  await page.getByTestId("uniform-3d-toggle").click();
  const model = page.getByTestId("uniform-model");
  await expect(model).toHaveAttribute("data-ready", "true", { timeout: 120_000 });

  const picture = async () => (await model.screenshot()).toString("base64");
  const front = await picture();
  await page.getByRole("slider", { name: "Turn the players" }).fill("180");
  await expect.poll(picture).not.toBe(front);
  const back = await picture();
  await pick(page, "main", "Red");
  await expect.poll(picture).not.toBe(back);

  await page.getByTestId("uniform-3d-toggle").click();
  await expect(model).toBeHidden();
});
