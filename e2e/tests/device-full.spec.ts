import { expect, test } from "@playwright/test";

import { setFull, useDeviceThatCanFill } from "../utils/deviceSpace";
import { goAhead, importTeamsFixture, resetAppState, startGameViaPlayBall } from "../utils/helpers";

test("a game on a full device says it isn't saved, until it is again", async ({ page }) => {
  await useDeviceThatCanFill(page);
  await page.addInitScript(() => {
    const sent: unknown[] = [];
    const blipitReport = (name: string, details: object) => void sent.push([name, details]);
    Object.assign(window, { sent, blipitReport });
  });
  await resetAppState(page);
  await startGameViaPlayBall(page);
  await page.evaluate(async () => {
    const voices = await caches.open("ballgame-booth-voices-1");
    await voices.put("/voice", new Response(new Uint8Array(2_000_000)));
  });
  await setFull(page, true);
  const note = page.getByRole("alert").filter({ hasText: "This game isn't being saved" });
  await expect(note).toBeVisible({ timeout: 30_000 });

  await note.getByRole("button", { name: "Free up space" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Remove Studio voices" }).click();
  await expect(dialog).toContainText("freed about 2 MB");
  expect(await page.evaluate(() => caches.has("ballgame-booth-voices-1"))).toBe(false);

  await expect(dialog).toContainText("can’t save");
  await setFull(page, false);
  await expect(dialog).toContainText("BlipIt can save again", { timeout: 30_000 });
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(note).toBeHidden();
  const sent = await page.evaluate(() =>
    (window as unknown as { sent: [string, { what?: string }][] }).sent
      .filter(([name]) => name.startsWith("storage_"))
      .map(([name, { what }]) => [name, what]),
  );
  expect(sent).toEqual([
    ["storage_full", "game"],
    ["storage_freed", undefined],
  ]);
});

for (const engine of ["classic", "new"]) {
  test(`a game started on a full device is saved once there is room, ${engine} engine`, async ({
    page,
  }) => {
    await useDeviceThatCanFill(page);
    await resetAppState(page);
    await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
    await page.evaluate(
      (on) => localStorage.setItem("_newEngine", on),
      engine === "new" ? "1" : "0",
    );
    await page.goto("/exhibition/new");
    await expect(page.getByTestId("new-game-custom-home-team-select")).not.toHaveValue("");
    await setFull(page, true);
    await page.getByTestId("play-ball-button").click();
    await expect(page.locator(`[data-engine="${engine}"]`)).toHaveCount(1);
    const note = page.getByRole("alert").filter({ hasText: "This game isn't being saved" });
    await expect(note).toBeVisible({ timeout: 30_000 });
    await setFull(page, false);
    await expect(note).toBeHidden({ timeout: 30_000 });
    await page.goto("/saves");
    await expect(page.getByTestId("load-save-button")).toHaveCount(1);
  });
}

test("a game left while the device is full is saved if there is room soon after", async ({
  page,
}) => {
  await useDeviceThatCanFill(page);
  await resetAppState(page);
  await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
  await page.goto("/exhibition/new");
  await expect(page.getByTestId("new-game-custom-home-team-select")).not.toHaveValue("");
  await setFull(page, true);
  await page.getByTestId("play-ball-button").click();
  await expect(page.getByRole("alert").filter({ hasText: "isn't being saved" })).toBeVisible();
  await page.getByTestId("back-to-home-button").click();
  await expect(page.getByTestId("space-notice")).toContainText("wasn’t saved");
  await setFull(page, false);
  await expect(page.getByTestId("space-notice")).toBeHidden({ timeout: 15_000 });
  await page.goto("/saves");
  await expect(page.getByTestId("load-save-button")).toHaveCount(1);
});

test("the notice below a page leaves its buttons within reach on a small phone", async ({
  page,
}) => {
  await useDeviceThatCanFill(page);
  await page.setViewportSize({ width: 360, height: 640 });
  await resetAppState(page);
  await page.goto("/teams/new");
  await page.getByTestId("custom-team-regenerate-defaults-button").click();
  await page.getByTestId("custom-team-save-button").click();
  const remove = page.getByTestId("custom-team-delete-button").first();
  await expect(remove).toBeVisible({ timeout: 10_000 });
  await setFull(page, true);
  await remove.click();
  await goAhead(page);
  const notice = page.getByTestId("space-notice");
  await expect(notice).toContainText("Some teams, or changes to them, weren’t saved.");
  await notice.getByRole("button", { name: "Free up space" }).click();
  await expect(page.getByRole("dialog")).toBeInViewport();
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await notice.getByRole("button", { name: "Dismiss space notice" }).click();
  await expect(notice).toBeHidden();

  // Nothing is written here by itself, and still the window sees that there is room again.
  await remove.click();
  await goAhead(page);
  await notice.getByRole("button", { name: "Free up space" }).click();
  await setFull(page, false);
  await expect(page.getByRole("dialog")).toContainText("BlipIt can save again", {
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await expect(notice).toBeHidden();
});
