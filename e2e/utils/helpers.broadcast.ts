import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import { type GameConfig, resetAppState } from "./helpers.core";
import { importTeamsFixture, startGameViaPlayBall } from "./helpers.flows";
import { computeSaveSignature } from "./helpers.gameplay";

/**
 * Helpers for 3D Broadcast. CI has no graphics card, so spec files start with
 * `test.use({ launchOptions: SOFTWARE_3D })` and are tagged `@desktop-only`: Chromium covers
 * every screen size by setting the viewport.
 */
export const SOFTWARE_3D = {
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
};

export type Decision = { kind: string; [key: string]: unknown };

/** The saved game state inside a save file, as plain JSON. */
export type SavedState = Record<string, unknown>;

/**
 * Opens the app in 3D, with any broadcast settings given. Call it before the first page load.
 * The choice is stored once per tab, so changes made during the test survive a reload.
 */
export const enter3D = async (page: Page, settings: object = {}): Promise<void> => {
  await page.addInitScript((stored) => {
    if (sessionStorage.getItem("e2e3D")) return;
    sessionStorage.setItem("e2e3D", "1");
    localStorage.setItem("gameView", JSON.stringify("broadcast"));
    localStorage.setItem("alertVolume", "0");
    localStorage.setItem("broadcastSettings", JSON.stringify({ quality: "low", ...stored }));
  }, settings);
};

export const stage = (page: Page): Locator => page.getByTestId("broadcast-stage");

export const waitForPicture = async (page: Page): Promise<void> => {
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 120_000 });
};

/** Starts an exhibition game and waits for the picture. Needs `enter3D` first. */
export const startGameIn3D = async (page: Page, options: GameConfig = {}): Promise<void> => {
  await startGameViaPlayBall(page, options);
  await waitForPicture(page);
};

interface LoadDecisionOptions {
  /** Changes the saved game before it is signed, for example the bases or the count. */
  editState?: (state: SavedState) => void;
}

/**
 * Loads a save that is waiting on a manager decision: a pinch hitter, or `decision` when given.
 * Needs `enter3D` first.
 */
export const loadDecision = async (
  page: Page,
  decision?: Decision,
  { editState }: LoadDecisionOptions = {},
): Promise<void> => {
  const file = path.resolve(__dirname, "../fixtures/pending-decision-pinch-hitter.json");
  const save = JSON.parse(readFileSync(file, "utf8"));
  const { state } = save.header.stateSnapshot;
  if (decision) state.pendingDecision = decision;
  editState?.(state);
  await resetAppState(page);
  await importTeamsFixture(page, "pending-decision-pinch-hitter-teams.json");
  save.sig = await computeSaveSignature(page, save.header, save.events);
  await page.getByTestId("home-load-saves-button").click();
  await page.getByTestId("import-save-file-input").setInputFiles({
    name: "save.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await waitForPicture(page);
};

/**
 * Runs the page's clock `speed` times faster and skips the drawing itself, so a whole game takes
 * a minute or two. All of the page's own code still runs. Call it before the first page load.
 *
 * Timers under 200 ms keep their real length: they wait for the page to catch up, and shortening
 * them makes the scheduler see states no viewer could. Screenshots are blank, and a decision's
 * ten-second countdown shrinks too, so answer decisions from inside the page.
 */
export const fastForward = async (page: Page, speed = 15): Promise<void> => {
  await page.addInitScript((k) => {
    const now = performance.now.bind(performance);
    const date = Date.now.bind(Date);
    const [start, startDate] = [now(), date()];
    performance.now = () => start + (now() - start) * k;
    Date.now = () => Math.round(startDate + (date() - startDate) * k);
    const shorten = (ms = 0) => (ms < 200 ? ms : ms / k);
    const timeout = window.setTimeout.bind(window);
    const interval = window.setInterval.bind(window);
    window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) =>
      timeout(run, shorten(ms), ...rest)) as typeof window.setTimeout;
    window.setInterval = ((run: TimerHandler, ms?: number, ...rest: unknown[]) =>
      interval(run, Math.max(4, shorten(ms)), ...rest)) as typeof window.setInterval;

    const gl = WebGL2RenderingContext.prototype as unknown as Record<string, () => void>;
    for (const call of [
      "drawElements",
      "drawArrays",
      "drawElementsInstanced",
      "drawArraysInstanced",
      "drawRangeElements",
      "clear",
      "blitFramebuffer",
    ]) {
      gl[call] = () => {};
    }
  }, speed);
};
