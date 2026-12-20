import { type Browser, expect, type Page, test } from "@playwright/test";

import {
  createAutogenSeason,
  loadFixture,
  pauseGame,
  resumeGame,
  startAutogenSeasonFromHub,
} from "../utils/helpers";
import {
  CAMERA,
  canvas,
  ERROR,
  logEntries,
  MODE,
  openBroadcast,
  QUALITY,
  startPausedGame,
  VIEWPORT,
} from "./broadcast-test-helpers";

/** Exercise two other seed consumers without surrendering the live game. */
async function visitSetupAndPlayLeagueDay(page: Page): Promise<void> {
  const field = page.getByTestId(VIEWPORT);
  const original = await field.evaluateHandle((node) => node);
  const log = await logEntries(page).allTextContents();
  await page.getByTestId("broadcast-pip").click();
  const player = page.getByTestId("floating-player");
  await expect(player).toHaveAttribute("data-destination", "inline");
  await page.getByTestId("back-to-home-button").click();
  await page.getByTestId("home-new-game-button").click();
  await page.getByTestId("seed-input").fill("differentgame");
  const away = page.getByTestId("new-game-custom-away-team-select");
  await expect(away).not.toHaveValue("");
  await page.getByTestId("new-game-custom-home-team-select").selectOption(await away.inputValue());
  await expect(page.getByTestId("play-ball-button")).toBeDisabled();
  await page.getByTestId("new-game-back-home-button").click();
  await page.getByTestId("home-browse-leagues-button").click();
  await startAutogenSeasonFromHub(page);
  await page.getByTestId("simulate-day-button").click();
  await expect(page.getByLabel(/^Season progress: day 2 of /)).toBeVisible({ timeout: 30_000 });
  await player.getByRole("button", { name: "Return to game" }).click();
  await expect(field).toBeVisible();
  expect(await original.evaluate((node) => node.isConnected)).toBe(true);
  await expect(page.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");
  expect(await logEntries(page).allTextContents()).toEqual(log);
}

/** Run one full, identically seeded game with independent browser storage. */
async function runToFinal(browser: Browser, baseURL: string, broadcast: boolean): Promise<string> {
  const context = await browser.newContext({ baseURL, serviceWorkers: "block" });
  const page = await context.newPage();
  try {
    if (broadcast) {
      await page.addInitScript(() => {
        Object.defineProperty(window, "documentPictureInPicture", { value: undefined });
        Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
      });
    }
    await startPausedGame(page);
    if (broadcast) {
      await openBroadcast(page);
      await page.getByTestId(QUALITY).selectOption("low");
      await visitSetupAndPlayLeagueDay(page);
    }
    await page.getByTestId("speed-slider").fill("3");
    await expect(page.getByTestId("speed-slider")).toHaveAttribute("aria-valuetext", "Instant");
    await resumeGame(page);
    await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 60_000 });
    if (broadcast) {
      await expect(page.getByTestId(MODE)).toHaveValue("broadcast");
      await expect(page.getByTestId(ERROR)).not.toBeVisible();
    }
    const scoreboard = await page.getByTestId("scoreboard").textContent();
    const fullLog = await logEntries(page).allTextContents();
    expect(fullLog.length).toBeGreaterThan(20);
    return JSON.stringify({ scoreboard, fullLog });
  } finally {
    await context.close();
  }
}

// Explicitly enable Chromium's fallback device in software-rendered CI. These
// checks validate interactions and simulation only, not real-world GPU FPS.
test.use({
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  serviceWorkers: "block",
});

const renderingTags = ["@chromium-only", "@webgl"];
test.describe("3D Broadcast functional rendering", { tag: renderingTags }, () => {
  test(
    "identical seed yields identical full-game scoreboard and play-by-play in both modes",
    { tag: "@desktop-only" },
    async ({ browser, baseURL }) => {
      test.slow();
      const appUrl = baseURL ?? "http://localhost:5173";
      expect(await runToFinal(browser, appUrl, false)).toEqual(
        await runToFinal(browser, appUrl, true),
      );
    },
  );

  test("switches during a game and keeps the scoreboard, log and pause controls", async ({
    page,
  }) => {
    await startPausedGame(page);
    const score = await page.getByTestId("scoreboard").textContent();
    const playLog = await logEntries(page).allTextContents();

    await openBroadcast(page);
    await expect(page.getByTestId("scoreboard")).toHaveText(score ?? "");
    await expect(page.getByTestId("play-by-play-log")).toBeVisible();
    await expect(page.getByTestId("pause-play-button")).toHaveAttribute(
      "aria-label",
      "Resume game",
    );
    expect(await logEntries(page).allTextContents()).toEqual(playLog);

    await page.getByTestId(QUALITY).selectOption("low");
    await page.getByTestId(CAMERA).selectOption("wide");
    await page
      .getByLabel("Game viewing mode", { exact: true })
      .getByText("Stadium audio", { exact: true })
      .click();
    const crowd = page.getByRole("slider", { name: "Crowd volume" });
    const ambience = page.getByRole("slider", { name: "Stadium ambience volume" });
    const effects = page.getByRole("slider", { name: "Sound effects volume" });
    await crowd.fill("0.4");
    await ambience.fill("0.6");
    await effects.fill("0.8");
    await expect(crowd).toHaveValue("0.4");
    await expect(ambience).toHaveValue("0.6");
    await expect(effects).toHaveValue("0.8");
    await expect(page.getByTestId(QUALITY)).toHaveValue("low");
    await expect(page.getByTestId(CAMERA)).toHaveValue("wide");
    await expect(page.getByTestId("broadcast-fullscreen")).toBeVisible();

    // Mode switches must not reset the authoritative state or leave a hidden
    // rendering surface allocating a GPU context.
    await page.getByTestId(MODE).selectOption("classic");
    await expect(canvas(page)).toHaveCount(0);
    await expect(page.getByTestId("field-view")).toBeVisible();
    expect(await logEntries(page).allTextContents()).toEqual(playLog);
    await openBroadcast(page);
    await expect(page.getByTestId(QUALITY)).toHaveValue("low");
    await expect(page.getByTestId(CAMERA)).toHaveValue("wide");

    await page
      .getByLabel("Game viewing mode", { exact: true })
      .getByText("Stadium audio", { exact: true })
      .click();
    await expect(crowd).toHaveValue("0.4");
    await expect(ambience).toHaveValue("0.6");
    await expect(effects).toHaveValue("0.8");

    // A restored session should honor persistent preferences as well.
    await page.getByTestId("back-to-home-button").click();
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await page.getByTestId("home-resume-current-game-button").click();
    await expect(page.getByTestId(VIEWPORT)).toHaveAttribute("data-ready", "true", {
      timeout: 30_000,
    });
    await expect(page.getByTestId(MODE)).toHaveValue("broadcast");
    await expect(page.getByTestId(QUALITY)).toHaveValue("low");
    await expect(page.getByTestId(CAMERA)).toHaveValue("wide");
    await expect(page.getByTestId("scoreboard")).toBeVisible();
  });

  test("manager controls remain usable in broadcast mode", async ({ page }) => {
    await startPausedGame(page);
    await openBroadcast(page);
    const manager = page.getByTestId("manager-mode-toggle");
    await manager.check();
    await expect(manager).toBeChecked();
    const manage = page.getByTestId("broadcast-manage");
    await expect(manage).toBeVisible();
    const info = page.getByRole("button", { name: "Scoreboard details" });
    await info.click();
    const details = page.getByRole("region", { name: "Scoreboard details" });
    // This point in the first team row lies over the closed Manage drawer.
    // Checking visibility alone missed the button intercepting taps here.
    await details.click({ position: { x: 24, y: 20 }, trial: true });
    await info.press("Escape");
    await expect(details).toBeHidden();
    await manage.click({ trial: true });
    await expect(page.getByRole("combobox").filter({ hasText: "Balanced" })).toBeVisible();
    await manager.uncheck();
    await expect(manager).not.toBeChecked();
    await expect(canvas(page)).toBeVisible();
  });

  test("league spectator games support 3D without exposing manager controls", async ({ page }) => {
    await createAutogenSeason(page);
    await page.getByTestId("season-nav-schedule").click();
    await expect(page.getByTestId("season-schedule")).toBeVisible();
    await page.locator("[data-testid^='watch-game-']").first().click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await openBroadcast(page);
    await expect(page.getByTestId("manager-mode-toggle")).not.toBeVisible();
    await expect(page.getByTestId("pause-play-button")).toBeVisible();
  });

  test("saved game loads directly into the preferred 3D view", async ({ page }) => {
    await startPausedGame(page);
    await openBroadcast(page);
    await page.getByTestId("back-to-home-button").click();
    await expect(page).toHaveURL("/", { timeout: 15_000 });
    await expect(page.getByTestId("home-screen")).toBeVisible({ timeout: 15_000 });
    await page.reload();
    await loadFixture(page, "mid-game-with-rbi.json");

    await expect(page.getByTestId(MODE)).toHaveValue("broadcast");
    await expect(page.getByTestId(VIEWPORT)).toHaveAttribute("data-ready", "true", {
      timeout: 30_000,
    });
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await expect(page.getByTestId("pause-play-button")).toBeVisible();
  });

  test("a corrupt player asset produces a recoverable Classic fallback", async ({ page }) => {
    let corruptResponses = 0;
    await page.route("**/*.glb", (route) => {
      corruptResponses++;
      return route.fulfill({ status: 200, contentType: "model/gltf-binary", body: "invalid glTF" });
    });
    await startPausedGame(page);
    const playLog = await logEntries(page).allTextContents();
    await page.getByTestId(MODE).selectOption("broadcast");
    await expect(page.getByTestId(ERROR)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId(MODE)).toHaveValue("classic");
    await expect(page.getByTestId("field-view")).toBeVisible();
    expect(await logEntries(page).allTextContents()).toEqual(playLog);

    expect(corruptResponses).toBeGreaterThan(0);
    await page.unroute("**/*.glb");
    await openBroadcast(page);
    await expect(page.getByTestId("scoreboard")).toBeVisible();
  });

  test("context loss releases the 3D viewport and keeps the paused game", async ({ page }) => {
    await startPausedGame(page);
    const playLog = await logEntries(page).allTextContents();
    await openBroadcast(page);
    const lost = await canvas(page).evaluate((element: HTMLCanvasElement) => {
      const gl = element.getContext("webgl2");
      const extension = gl?.getExtension("WEBGL_lose_context");
      if (!extension) return false;
      extension.loseContext();
      return true;
    });
    expect(lost).toBe(true);
    await expect(page.getByTestId(ERROR)).toBeVisible({ timeout: 30_000 });
    await expect(canvas(page)).toHaveCount(0);
    await expect(page.getByTestId(MODE)).toHaveValue("classic");
    expect(await logEntries(page).allTextContents()).toEqual(playLog);
  });

  test("free camera supports pointer movement without hiding controls", async ({ page }) => {
    await startPausedGame(page);
    await openBroadcast(page);
    await page.getByTestId(QUALITY).selectOption("low");
    await page.getByTestId(CAMERA).selectOption("free");
    const target = canvas(page);
    const box = await target.boundingBox();
    expect(box).not.toBeNull();
    if (!box) throw new Error("Expected a visible broadcast canvas");
    expect(box.height).toBeGreaterThan(50);

    // Exercise real browser input events: mouse drag on desktop, Chromium
    // touch events for mobile emulation (not physical-device performance QA).
    const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
    if (touch) {
      const cdp = await page.context().newCDPSession(page);
      try {
        const x = Math.round(box.x + box.width / 2);
        const y = Math.round(box.y + box.height / 2);
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
        await cdp.send("Input.dispatchTouchEvent", {
          type: "touchMove",
          touchPoints: [{ x: x + 20, y: y + 10 }],
        });
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      } finally {
        await cdp.detach();
      }
    } else {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 2 + 10);
      await page.mouse.up();
    }

    await expect(page.getByTestId(CAMERA)).toHaveValue("free");
    await expect(page.getByTestId("pause-play-button")).toBeVisible();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
    ).toBeLessThanOrEqual(1);
  });

  test(
    "paces a real play, holds accessible results while paused, and reveals once on skip",
    { tag: "@desktop-only" },
    async ({ page }) => {
      test.slow();
      await startPausedGame(page);
      await openBroadcast(page);
      await page.getByTestId(QUALITY).selectOption("low");
      const viewport = page.getByTestId(VIEWPORT);
      const scorebug = viewport.getByRole("region", { name: "Broadcast scoreboard" });
      await expect(scorebug).toBeVisible();
      await expect(scorebug.getByRole("group", { name: "Current matchup" })).toBeVisible();
      await expect(scorebug.getByRole("list", { name: "Base occupancy" })).toBeVisible();
      await expect(
        page.getByText("Realistic Broadcast", { exact: true }).filter({ visible: true }),
      ).toBeVisible();
      await page.getByTestId("speed-slider").fill("0"); // Slow gives enough time to observe the held frame.
      const beforeLog = await logEntries(page).allTextContents();
      const beforeScoreboard = await page.getByTestId("scoreboard").textContent();
      const beforeScores = await scorebug.getByRole("list", { name: "Team scores" }).textContent();
      const skip = viewport.getByRole("button", { name: "Skip current play" });
      // Click the real pause control on the first committed presentation. A
      // Playwright round-trip plus two actionability frames can take longer
      // than the entire windup on a software GPU. Observe the DOM here, not a
      // renderer timer or an implementation-specific simulation callback.
      await viewport.evaluate((field) => {
        const pause = document.querySelector<HTMLButtonElement>(
          '[data-testid="pause-play-button"]',
        );
        if (!pause) throw new Error("Missing pause control");
        const observer = new MutationObserver(() => {
          if (!field.querySelector('button[aria-label="Skip current play"]')) return;
          observer.disconnect();
          if (pause.getAttribute("aria-label") === "Pause game") pause.click();
        });
        observer.observe(field, { childList: true, subtree: true });
      });
      await page.getByTestId("pause-play-button").click();
      await expect(skip).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId("pause-play-button")).toHaveAttribute(
        "aria-label",
        "Resume game",
      );
      expect(await logEntries(page).allTextContents()).toEqual(beforeLog);
      await expect(page.getByTestId("scoreboard")).toHaveText(beforeScoreboard ?? "");
      await expect(scorebug.getByRole("list", { name: "Team scores" })).toHaveText(
        beforeScores ?? "",
      );
      await expect(skip).toBeVisible();
      // Skip is presentation-only, not another pitch. A skipped frame must reveal
      // the already-authoritative result without unpausing the scheduler.
      await skip.click();
      await expect(skip).not.toBeVisible();
      await expect.poll(() => logEntries(page).count()).toBeGreaterThan(beforeLog.length);
      const afterLog = await logEntries(page).allTextContents();
      expect(afterLog.slice(-beforeLog.length)).toEqual(beforeLog);
      await expect(page.getByTestId("pause-play-button")).toHaveAttribute(
        "aria-label",
        "Resume game",
      );
      // The scorebug is embedded in the owned viewport, so it remains available
      // in browser fullscreen as well as ordinary layout.
      const fullscreen = viewport.getByRole("button", { name: "Fullscreen", exact: true });
      const supportsFullscreen = await viewport.evaluate((element) =>
        Boolean(document.fullscreenEnabled && element.requestFullscreen),
      );
      await fullscreen.click();
      if (supportsFullscreen) {
        await expect(
          viewport.getByRole("button", { name: "Exit fullscreen", exact: true }),
        ).toBeVisible();
        expect(await viewport.evaluate((element) => document.fullscreenElement === element)).toBe(
          true,
        );
        await expect(scorebug).toBeVisible();
        await expect(viewport.getByRole("button", { name: "Resume game" })).toBeVisible();
        await expect(viewport.getByRole("button", { name: "Next pitch" })).toBeEnabled();
        await viewport.getByRole("button", { name: "Replay last play" }).click();
        await expect(viewport.getByRole("slider", { name: "Replay position" })).toBeVisible();
        await expect(viewport.getByRole("button", { name: "Next pitch" })).toHaveCount(0);
        await viewport.getByRole("button", { name: "Exit replay" }).click();
        await expect(viewport.getByRole("button", { name: "Next pitch" })).toBeEnabled();
        await viewport.getByRole("button", { name: "Exit fullscreen", exact: true }).click();
      } else {
        await expect(page.getByText("Fullscreen is unavailable on this device.")).toBeVisible();
      }
      expect(await logEntries(page).allTextContents()).toEqual(afterLog);
    },
  );
});
