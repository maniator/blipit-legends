import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import { ASKED_WHEN, type Question } from "./decisionMoments";
import { type GameConfig, resetAppState } from "./helpers.core";
import { importTeamsFixture, startGameViaPlayBall } from "./helpers.flows";
import { computeSaveSignature } from "./helpers.gameplay";

/**
 * Helpers for 3D Broadcast. Most machines in CI have no graphics card, so spec files start with
 * `test.use({ launchOptions: SOFTWARE_3D })` and are tagged `@desktop-only`: Chromium covers
 * every screen size by setting the viewport. On GitHub's Macs, `E2E_MAC_GRAPHICS` draws with the
 * machine's graphics instead; only the full Chromium can do that, not the headless shell.
 */
export const SOFTWARE_3D = process.env.E2E_MAC_GRAPHICS
  ? { channel: "chromium", args: ["--use-angle=metal"] }
  : { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] };

/** The saved game state inside a save file, as plain JSON. */
export type SavedState = Record<string, unknown>;

/**
 * Makes the drawing calls do nothing, so 3D keeps time on a machine without a graphics card. All
 * of the page's own code still runs and the page around the picture is the real thing; only the
 * picture is blank. Call it before the first page load.
 */
export const skipDrawing = (page: Page): Promise<void> =>
  page.addInitScript(() => {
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
  });

/**
 * Opens the app in 3D, with any broadcast settings given. Call it before the first page load.
 * The choice is stored once per tab, so changes made during the test survive a reload. The
 * picture stays blank (see `skipDrawing`), except on GitHub's Macs, which have graphics.
 */
export const enter3D = async (page: Page, settings: object = {}): Promise<void> => {
  if (!process.env.E2E_MAC_GRAPHICS) await skipDrawing(page);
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

export const introButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Skip the introductions" });

/** Ends the pregame of a new game, which takes a minute and a half. The first pitch comes next. */
export const skipIntroductions = async (page: Page): Promise<void> => {
  // Drawing in software keeps the page too busy for a real pointer to wake hidden controls.
  await introButton(page).dispatchEvent("click");
  await expect(introButton(page)).toHaveCount(0);
};

export interface LoadDecisionOptions {
  /** Who the user manages; the saved game has the away team, at bat. */
  managedTeam?: 0 | 1;
  /** Changes the saved game before it is signed, for example the bases or the count. */
  editState?: (state: SavedState) => void;
  /** Runs on the home screen once both teams exist, before the game is loaded. */
  prepareTeams?: () => Promise<void>;
}

/**
 * Loads a save in which the manager is asked right away: about a pinch hitter, or `question` when
 * given. `editState` can change that.
 */
export const importDecision = async (
  page: Page,
  question: Question = "pinch hitter",
  { editState, managedTeam, prepareTeams }: LoadDecisionOptions = {},
): Promise<void> => {
  const file = path.resolve(__dirname, "../fixtures/pending-decision-pinch-hitter.json");
  const save = JSON.parse(readFileSync(file, "utf8"));
  const { setup, stateSnapshot } = save.header;
  const moment = ASKED_WHEN[question];
  Object.assign(stateSnapshot.state, moment.state);
  setup.managedTeam = managedTeam ?? moment.managedTeam ?? 0;
  setup.decisionValues = { ...setup.decisionValues, ...moment.decisionValues };
  editState?.(stateSnapshot.state);
  await resetAppState(page);
  await importTeamsFixture(page, "pending-decision-pinch-hitter-teams.json");
  await prepareTeams?.();
  save.sig = await computeSaveSignature(page, save.header, save.events);
  await page.getByTestId("home-load-saves-button").click();
  await page.getByTestId("import-save-file-input").setInputFiles({
    name: "save.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(save)),
  });
};

/**
 * `importDecision` in 3D: also waits for the picture, and for the question unless `isAsked` says
 * that `editState` took it away. Needs `enter3D` first.
 */
export const loadDecision = async (
  page: Page,
  question?: Question,
  { isAsked = true, ...options }: LoadDecisionOptions & { isAsked?: boolean } = {},
): Promise<void> => {
  await importDecision(page, question, options);
  await waitForPicture(page);
  if (isAsked)
    await expect(page.getByTestId("manager-decision-panel")).toBeVisible({ timeout: 30_000 });
};

/**
 * Runs the page's clock up to `speed` times faster and skips the drawing itself, so a whole game
 * takes a few minutes. All of the page's own code still runs. Call it before the first page load.
 *
 * No frame ever covers more than a tenth of a second of game time, like a slow phone. Longer
 * frames jump over short waits, and hid a bug that froze real games. Frames run back to back
 * instead of 60 times a second to make up for it.
 *
 * Timeouts under 200 ms keep their real length: they wait for the page to catch up, and shortening
 * them makes the scheduler see states no viewer could. Screenshots are blank, and a decision's
 * ten-second countdown shrinks too, so answer decisions from inside the page.
 */
export const fastForward = async (page: Page, speed = 20): Promise<void> => {
  await skipDrawing(page);
  await page.addInitScript((k) => {
    const LONGEST_FRAME = 100;
    const slowed = window as { clockSpeed?: number };
    const now = performance.now.bind(performance);
    const timeout = window.setTimeout.bind(window);
    const stopTimeout = window.clearTimeout.bind(window);
    const start = now();
    const startDate = Date.now();
    let real = start;
    let clock = start;
    performance.now = () => clock;
    Date.now = () => Math.round(startDate + clock - start);

    // Ids far above the browser's own, which short timers still use.
    let nextId = 1e9;
    let frames = new Map<number, FrameRequestCallback>();
    let running = new Map<number, FrameRequestCallback>();
    const timers = new Map<number, { due: number; every: number | null; run: () => void }>();
    const wait = (run: TimerHandler, ms: number, rest: unknown[], repeat: boolean): number => {
      const call = () => (run as (...args: unknown[]) => void)(...rest);
      timers.set(++nextId, { due: clock + ms, every: repeat ? ms : null, run: call });
      return nextId;
    };
    window.setTimeout = ((run: TimerHandler, ms = 0, ...rest: unknown[]) =>
      ms < 200 ? timeout(run, ms, ...rest) : wait(run, ms, rest, false)) as typeof setTimeout;
    window.setInterval = ((run: TimerHandler, ms = 0, ...rest: unknown[]) =>
      wait(run, Math.max(ms, 16), rest, true)) as typeof setInterval;
    window.clearTimeout = window.clearInterval = (id) => {
      timers.delete(Number(id));
      stopTimeout(id);
    };
    window.requestAnimationFrame = (run) => {
      frames.set(++nextId, run);
      return nextId;
    };
    window.cancelAnimationFrame = (id) => {
      frames.delete(id);
      running.delete(id);
    };
    /** Like the browser, one failing callback must not cost the others their turn. */
    const safely = (run: () => void) => {
      try {
        run();
      } catch (error) {
        reportError(error);
      }
    };

    const channel = new MessageChannel();
    const again = () => channel.port2.postMessage(null);
    channel.port1.onmessage = () => {
      // Asked for first, so an error in the page's own code cannot stop the clock.
      timeout(again, 0);
      const elapsed = now() - real;
      real += elapsed;
      clock += Math.min(elapsed * (slowed.clockSpeed ?? k), LONGEST_FRAME);
      for (const [id, timer] of [...timers].sort((a, b) => a[1].due - b[1].due)) {
        if (timer.due > clock || !timers.has(id)) continue;
        if (timer.every === null) timers.delete(id);
        else timer.due = clock + timer.every;
        safely(timer.run);
      }
      running = frames;
      frames = new Map();
      for (const [id, run] of [...running]) if (running.has(id)) safely(() => run(clock));
    };
    again();
  }, speed);
};

/** Changes the speed `fastForward` set, for example to press buttons that go away by themselves. */
export const setClockSpeed = (page: Page, speed: number): Promise<void> =>
  page.evaluate((k) => {
    (window as { clockSpeed?: number }).clockSpeed = k;
  }, speed);
