import { expect, type Page, test, type TestInfo } from "@playwright/test";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import type { RxdbExportedSave } from "../../src/storage/types";
import { computeSaveSignature, loadFixture, pauseGame } from "../utils/helpers";
import { canvas, openBroadcast, VIEWPORT } from "./broadcast-test-helpers";

const longTeam = "Boston International Championship Pioneers";
const longRunner = "Alexandria Montgomery-Fernandez Jr.";

async function openBasesLoaded(page: Page, testInfo: TestInfo) {
  const original = path.resolve(__dirname, "../fixtures/pr-regression-inning8-save.json");
  const save = JSON.parse(await readFile(original, "utf8")) as Extract<
    RxdbExportedSave,
    { version: 1 }
  >;
  const state = save.header.stateSnapshot!.state;
  state.teamLabels[0] = longTeam;
  state.pitcherPitchCount = [103, 89];
  const third = state.lineupOrder[1][3];
  state.playerOverrides[1][third].nickname = longRunner;
  state.baseLayout[2] = 1;
  state.baseRunnerIds[2] = third;
  save.sig = await computeSaveSignature(page, save.header, save.events);
  const fixture = testInfo.outputPath("bases-loaded.json");
  await writeFile(fixture, JSON.stringify(save));
  await loadFixture(page, fixture, "pr-regression-teams.json");
  await pauseGame(page);
  await openBroadcast(page);
}

async function expectUnobstructed(page: Page) {
  const scoreboard = page.getByRole("region", { name: "Broadcast scoreboard" });
  const box = (await scoreboard.boundingBox())!;
  const picture = (await canvas(page).boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(picture.y + 1);
  expect(picture.height).toBeGreaterThan(180);
  expect(box.height).toBeLessThanOrEqual(100);
  expect(await scoreboard.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(1);
  await expect(scoreboard.getByRole("group", { name: /Pitcher: .*103 pitches/ })).toBeVisible();
  await expect(scoreboard.getByRole("group", { name: /Batter: / })).toBeVisible();
  await expect(
    scoreboard
      .getByRole("list", { name: "Base occupancy" })
      .getByLabel("Third base: " + longRunner),
  ).toBeVisible();
}

test.use({ launchOptions: { args: ["--enable-unsafe-swiftshader"] }, serviceWorkers: "block" });
test(
  "scorebug preserves the full camera frame and long identities through rotation and fullscreen",
  { tag: ["@chromium-only", "@webgl"] },
  async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await openBasesLoaded(page, testInfo);
    await expect(page.getByTestId(VIEWPORT)).toBeInViewport({ ratio: 0.99 });
    const info = page.getByRole("button", { name: "Scoreboard details" });
    const panel = page.getByRole("region", { name: "Scoreboard details" });
    for (const [width, height] of [
      [320, 568],
      [568, 320],
      [915, 412],
    ]) {
      await page.setViewportSize({ width, height });
      await page.getByTestId(VIEWPORT).scrollIntoViewIfNeeded();
      await expectUnobstructed(page);
      if (testInfo.project.use.hasTouch) await info.tap();
      else await info.press("Enter");
      await expect(panel.getByText(longTeam)).toBeVisible();
      await expect(panel.getByRole("listitem")).toHaveCount(3);
      await panel.getByText(longRunner).scrollIntoViewIfNeeded();
      await expect(panel.getByText(longRunner)).toBeInViewport();
      expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await panel.press("Escape");
      await expect(info).toBeFocused();
      await expect(info).toHaveAttribute("aria-expanded", "false");
    }
    await page.getByRole("button", { name: "Fullscreen", exact: true }).click();
    await expect(page.getByRole("button", { name: "Exit fullscreen", exact: true })).toBeVisible();
    await expectUnobstructed(page);
    await info.click();
    await expect(panel.getByText(longRunner)).toBeVisible();
    await page.getByRole("button", { name: "Exit fullscreen", exact: true }).click();
    await expect(page.getByTestId("pause-play-button")).toHaveAttribute(
      "aria-label",
      "Resume game",
    );
  },
);
