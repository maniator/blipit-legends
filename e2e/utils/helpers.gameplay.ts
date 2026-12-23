import { expect, type Page } from "@playwright/test";

/** Opens what 3D folds away under the picture. Classic has no fold. */
export async function openGameDetails(page: Page): Promise<void> {
  const details = page.getByTestId("game-details");
  if ((await details.count()) === 0 || (await details.getAttribute("open")) !== null) return;
  // The page's own click, as in 3D the picture's controls may be moving over the line.
  await details.locator("> summary").dispatchEvent("click");
  await expect(details).toHaveAttribute("open");
}

/** Switches the play-by-play from a line for each play to every pitch. */
export async function showEveryPitch(page: Page): Promise<void> {
  await openGameDetails(page);
  const button = page.getByRole("button", { name: "Show every pitch" });
  if (await button.isVisible()) await button.click();
}

/** Shows every pitch and waits until at least `count` log entries are visible. */
export async function waitForLogLines(page: Page, count: number, timeout = 60_000): Promise<void> {
  await showEveryPitch(page);
  await expect(page.getByTestId("play-by-play-log")).toBeVisible({ timeout: 10_000 });
  await expect(async () => {
    const entries = page.getByTestId("play-by-play-log").locator("[data-log-index]");
    const count_ = await entries.count();
    expect(count_).toBeGreaterThanOrEqual(count);
  }).toPass({ timeout, intervals: [500, 1000, 1000] });
}

/**
 * Returns a deterministic signature from the first five historical log lines.
 */
export async function captureGameSignature(
  page: Page,
  minLines = 5,
  logTimeout = 60_000,
): Promise<string> {
  await waitForLogLines(page, minLines, logTimeout);
  const logEl = page.getByTestId("play-by-play-log");
  const parts = await Promise.all(
    [0, 1, 2, 3, 4].map(async (i) => {
      const entry = logEl.locator(`[data-log-index="${i}"]`);
      return (await entry.textContent()) ?? "";
    }),
  );
  return parts.join("|");
}

export async function assertFieldAndLogVisible(page: Page): Promise<void> {
  const field = page.getByTestId("field-view");
  const scoreboard = page.getByTestId("scoreboard");

  await expect(field).toBeVisible();
  await expect(scoreboard).toBeVisible();

  const fieldBox = await field.boundingBox();
  expect(fieldBox).not.toBeNull();
  expect(fieldBox!.width).toBeGreaterThan(50);
  expect(fieldBox!.height).toBeGreaterThan(50);

  const scoreBox = await scoreboard.boundingBox();
  expect(scoreBox).not.toBeNull();
  expect(scoreBox!.width).toBeGreaterThan(50);
}

export async function disableAnimations(page: Page): Promise<void> {
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0ms !important;
        animation-delay: 0ms !important;
        transition-duration: 0ms !important;
        transition-delay: 0ms !important;
      }
    `,
  });
}

/**
 * Ensures visible gameplay surfaces do not leak raw custom team IDs.
 */
export async function expectNoRawIdsVisible(page: Page): Promise<void> {
  const RAW_ID_PATTERN = /custom:|ct_[a-z0-9]/i;

  // Classic's scoreboard, or the scorebug that replaces it in 3D Broadcast.
  const scoreboardText = await page
    .getByTestId("scoreboard")
    .or(page.getByTestId("broadcast-scorebug"))
    .textContent();
  expect(scoreboardText ?? "").not.toMatch(RAW_ID_PATTERN);

  const logEl = page.getByTestId("play-by-play-log");
  if (await logEl.isVisible()) {
    const logText = await logEl.textContent();
    expect(logText ?? "").not.toMatch(RAW_ID_PATTERN);
  }

  const playsOnly = page.getByRole("button", { name: "Show plays only" });
  if (await playsOnly.isVisible()) await playsOnly.click();
  const linesEl = page.getByTestId("play-lines");
  if (await linesEl.isVisible()) {
    const linesText = await linesEl.textContent();
    expect(linesText ?? "").not.toMatch(RAW_ID_PATTERN);
  }
}

export async function computeSaveSignature(
  page: Page,
  header: unknown,
  events: unknown[],
): Promise<string> {
  return page.evaluate(
    ([h, ev]) => {
      const RXDB_EXPORT_KEY = "ballgame:rxdb:v1";
      let hash = 0x811c9dc5;
      const str = RXDB_EXPORT_KEY + JSON.stringify({ header: h, events: ev });
      for (let i = 0; i < str.length; i++) {
        hash ^= str.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
      return hash.toString(16).padStart(8, "0");
    },
    [header, events] as const,
  );
}

export async function computeTeamsSignature(page: Page, payload: unknown): Promise<string> {
  return page.evaluate((p) => {
    const TEAMS_EXPORT_KEY = "ballgame:teams:v1";
    let hash = 0x811c9dc5;
    const str = TEAMS_EXPORT_KEY + JSON.stringify(p);
    for (let i = 0; i < str.length; i++) {
      hash ^= str.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash.toString(16).padStart(8, "0");
  }, payload);
}

export async function pauseGame(page: Page): Promise<void> {
  const btn = page.getByTestId("pause-play-button");
  await btn.waitFor({ state: "visible", timeout: 10_000 });
  const label = await btn.getAttribute("aria-label");
  if (label !== "Resume game") {
    await btn.click();
    await expect(btn).toHaveAttribute("aria-label", "Resume game", { timeout: 5_000 });
  }
}

export async function resumeGame(page: Page): Promise<void> {
  const btn = page.getByTestId("pause-play-button");
  await btn.waitFor({ state: "visible", timeout: 10_000 });
  const label = await btn.getAttribute("aria-label");
  if (label !== "Pause game") {
    await btn.click();
    await expect(btn).toHaveAttribute("aria-label", "Pause game", { timeout: 5_000 });
  }
}
