import { expect, type Locator, test } from "@playwright/test";

import { importTeamsFixture, loadFixture, pauseGame, resetAppState } from "../utils/helpers";

async function expectTouchTarget(control: Locator) {
  await expect(control).toBeVisible();
  const box = (await control.boundingBox())!;
  expect(box.height, String(control)).toBeGreaterThanOrEqual(44);
  expect(box.width, String(control)).toBeGreaterThanOrEqual(44);
}

test.describe("Touch navigation and dialogs", { tag: "@mobile-only" }, () => {
  test.use({ viewport: { width: 320, height: 568 } });

  test("the home menu clears the audio bar and stays reachable after rotation", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 393, height: 659 });
    await resetAppState(page);
    const link = page.getByRole("link", { name: "naftali.dev" });
    const bar = page.getByTestId("app-volume-bar");
    await expectTouchTarget(link);
    const box = (await link.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
    await page.setViewportSize({ width: 568, height: 320 });
    const home = page.getByTestId("home-screen");
    await home.evaluate((el) => (el.scrollTop = el.scrollHeight));
    await link.tap({ trial: true });
    await page.getByTestId("home-contact-button").tap();
    await expect(page).toHaveURL(/\/contact$/);
  });

  test("exhibition setup fits above the audio bar and scrolls on rotation", async ({ page }) => {
    await resetAppState(page);
    await page.getByTestId("home-new-game-button").tap();
    const play = page.getByTestId("play-ball-button");
    const bar = page.getByTestId("app-volume-bar");
    await expectTouchTarget(page.getByTestId("new-game-back-home-button"));
    await expectTouchTarget(page.getByTestId("seed-input"));
    await expectTouchTarget(play);
    const playBox = (await play.boundingBox())!;
    expect(playBox.y + playBox.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
    await page.getByTestId("new-game-back-home-button").tap();
    await importTeamsFixture(page, "pr-regression-teams.json");
    await page.getByTestId("home-new-game-button").tap();
    await expectTouchTarget(page.getByTestId("new-game-custom-away-team-select"));
    const readyToPlay = (await play.boundingBox())!;
    expect(readyToPlay.y + readyToPlay.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
    const away = page.getByRole("radio").nth(1);
    const label = away.locator("..");
    await expectTouchTarget(label);
    await label.tap();
    await expect(away).toBeChecked();
    await expectTouchTarget(page.getByTestId("starting-pitcher-select"));
    await page.setViewportSize({ width: 568, height: 320 });
    const form = page.getByTestId("exhibition-setup-page");
    await form.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(play).toBeInViewport({ ratio: 1 });
    await play.tap();
    await expect(page.getByTestId("scoreboard")).toBeVisible();
  });

  test("the saves dialog stays open after a keyboard import error in landscape", async ({
    page,
  }) => {
    await loadFixture(page, "sample-save.json");
    await pauseGame(page);
    await page.getByTestId("saves-button").tap();
    const dialog = page.getByTestId("saves-modal");
    await expect(dialog).toBeVisible();
    await page.setViewportSize({ width: 568, height: 320 });
    await page.getByTestId("import-save-textarea").fill("{bad json");
    const submit = page.getByTestId("import-save-button");
    await submit.press("Enter");
    await expect(dialog).toBeVisible();
    await expect(page.getByTestId("import-error")).toHaveRole("alert");
    await expect(dialog).toHaveAccessibleName(/Saves/);
    for (const id of [
      "save-game-button",
      "import-save-file-input",
      "import-save-button",
      "export-history-button",
      "import-history-file-input",
      "saves-modal-close-button",
    ]) {
      await expectTouchTarget(page.getByTestId(id));
    }
    await page.getByTestId("saves-modal-close-button").tap();
    await expect(dialog).not.toBeVisible();
  });

  test("paste controls have separate touch areas and report invalid JSON", async ({ page }) => {
    await resetAppState(page);
    await page.getByTestId("home-load-saves-button").tap();
    await expectTouchTarget(page.getByTestId("import-save-file-input"));
    await page.getByTestId("paste-save-textarea").fill("{bad json");
    const submit = page.getByTestId("paste-save-button");
    await expectTouchTarget(submit);
    await submit.tap();
    await expect(page.getByTestId("import-error")).toHaveRole("alert");
    const saves = page.getByTestId("saves-page");
    expect(await saves.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  });
});
