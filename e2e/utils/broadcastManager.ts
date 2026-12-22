import { expect, type Locator, type Page } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import { computeSaveSignature, importTeamsFixture, resetAppState } from "./helpers";

/** Starting points and gestures shared by the Manager Mode in 3D tests. */

export type View = "classic" | "broadcast";
export type SavedState = Record<string, unknown> & { pendingDecision: unknown };
export interface Scenario {
  /** Who the viewer manages: 0 is the visitors, who are batting. */
  managedTeam?: 0 | 1;
  managerMode?: boolean;
  /** Replaces parts of the saved game. */
  state?: Record<string, unknown>;
}

const DRAWING = [
  "drawArrays",
  "drawElements",
  "drawArraysInstanced",
  "drawElementsInstanced",
  "drawRangeElements",
] as const;

/**
 * Chooses the view before the page opens. Drawing calls do nothing, so the broadcast keeps time
 * on a machine without a graphics card; everything around the picture is the real thing. The
 * announcers are muted because the first pitch waits for them.
 */
export const openIn = async (
  page: Page,
  view: View,
  pacing: "realistic" | "fast" = "fast",
): Promise<void> => {
  await page.addInitScript(
    ([chosen, pace, calls]) => {
      const once = (key: string, value: unknown) => {
        if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(value));
      };
      once("gameView", chosen);
      once("alertVolume", 0);
      once("speed", 150);
      once("broadcastSettings", {
        quality: "low",
        pacing: pace,
        muted: { booth: true, crowd: true, effects: true, music: true, pa: true },
      });
      for (const call of calls) WebGL2RenderingContext.prototype[call] = () => {};
    },
    [view, pacing, DRAWING] as const,
  );
};

/** Two spare hitters and two relievers a side, so every kind of change is possible. */
const BASE: Record<string, unknown> = {
  teams: ["ct_vis_visitors", "ct_vis_locals"],
  teamLabels: ["Visitors", "Locals"],
  rosterBench: [
    ["vis_ph1", "vis_ph2"],
    ["loc_ph1", "loc_ph2"],
  ],
  rosterPitchers: [
    ["vis_p0", "vis_p1", "vis_p2"],
    ["loc_p0", "loc_p1", "loc_p2"],
  ],
};
const EXTRA_PLAYERS: Record<string, { nickname: string; position: string }>[] = [
  {
    vis_p1: { nickname: "N. Fresh", position: "RP" },
    vis_p2: { nickname: "O. Spare", position: "RP" },
  },
  {
    loc_ph1: { nickname: "P. Bench", position: "LF" },
    loc_ph2: { nickname: "Q. Reserve", position: "1B" },
    loc_p1: { nickname: "R. Relief", position: "RP" },
    loc_p2: { nickname: "S. Setup", position: "RP" },
  },
];

/** The seventh inning, a runner on second, one out, C. Park batting for the visitors. */
export const loadScenario = async (page: Page, scenario: Scenario = {}): Promise<void> => {
  const file = path.resolve(__dirname, "../fixtures/pending-decision-pinch-hitter.json");
  const save = JSON.parse(readFileSync(file, "utf8"));
  const { setup, stateSnapshot } = save.header;
  Object.assign(stateSnapshot.state, BASE, scenario.state);
  stateSnapshot.state.playerOverrides = stateSnapshot.state.playerOverrides.map(
    (known: object, team: number) => ({ ...known, ...EXTRA_PLAYERS[team] }),
  );
  setup.managedTeam = scenario.managedTeam ?? 0;
  setup.managerMode = scenario.managerMode ?? true;
  await resetAppState(page);
  await importTeamsFixture(page, "pending-decision-pinch-hitter-teams.json");
  save.sig = await computeSaveSignature(page, save.header, save.events);
  await page.getByTestId("home-load-saves-button").click();
  await page.getByTestId("import-save-file-input").setInputFiles({
    name: "save.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await expect(
    page
      .getByTestId("scoreboard")
      .or(page.locator('[data-testid="broadcast-stage"][data-ready="true"]')),
  ).toBeVisible({ timeout: 120_000 });
};

export const decisionPanel = (page: Page): Locator => page.getByTestId("manager-decision-panel");
export const scorebug = (page: Page): Locator => page.getByTestId("broadcast-scorebug");
export const skipPlayButton = (page: Page): Locator =>
  page.getByRole("button", { name: "Skip to the end of this play" });
export const secondsLeft = async (page: Page): Promise<number> =>
  Number(await decisionPanel(page).getByRole("progressbar").getAttribute("aria-valuenow"));

/** Ends the play on screen if there is one. The button does nothing between plays. */
export const skipPlay = async (page: Page): Promise<void> => {
  await skipPlayButton(page).dispatchEvent("click");
};

/** Play-by-play so far, oldest line first. */
export const playByPlay = async (page: Page): Promise<string[]> => {
  const show = page.getByRole("button", { name: "Expand play-by-play" });
  if (await show.isVisible()) await show.click();
  // Read in one step: a pitch landing between finding the lines and reading them shifts the text.
  return page.evaluate(() =>
    [...document.querySelectorAll("[data-log-index]")].map((line) => line.textContent!).reverse(),
  );
};

const prompt = async (page: Page): Promise<string> =>
  (await decisionPanel(page).innerText())
    .replace(/auto-skip \d+s|timer paused/, "")
    .replace(/\s+/g, " ")
    .trim();

/**
 * Lets the game run on, skipping past the acting-out in 3D and passing on every further
 * decision, until `count` lines are public. Returns those lines and the prompts met on the way.
 */
export const playOn = async (
  page: Page,
  count: number,
): Promise<{ lines: string[]; prompts: string[] }> => {
  const prompts: string[] = [];
  const skipDecision = decisionPanel(page).getByRole("button", { name: /skip$/i });
  await expect(async () => {
    if (await skipDecision.isVisible()) {
      prompts.push(await prompt(page));
      await skipDecision.click();
      await expect(decisionPanel(page)).toHaveCount(0);
    }
    if (await skipPlayButton(page).count()) await skipPlay(page);
    expect((await playByPlay(page)).length).toBeGreaterThanOrEqual(count);
  }).toPass({ timeout: 60_000, intervals: [100] });
  return { lines: (await playByPlay(page)).slice(0, count), prompts };
};

export { prompt as decisionText };

/** Runs the 3D game on, skipping the acting-out, until it stops for the next decision. */
export const playToDecision = async (page: Page): Promise<void> => {
  await expect(async () => {
    if (await decisionPanel(page).isVisible()) return;
    await skipPlay(page);
    expect(await decisionPanel(page).isVisible()).toBe(true);
  }).toPass({ timeout: 120_000, intervals: [100] });
};

/** Taps on touch screens, clicks elsewhere, after waking controls that have stepped aside. */
export const press = async (page: Page, target: Locator): Promise<void> => {
  const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
  const act = (locator: Locator, options: object = {}) =>
    touch ? locator.tap(options) : locator.click(options);
  const idle = page.locator('[data-testid="broadcast-stage"] [data-idle="true"]');
  if (await idle.count()) {
    const box = (await page.getByTestId("broadcast-stage").boundingBox())!;
    await act(page.getByTestId("broadcast-stage"), {
      position: { x: box.width / 2, y: box.height / 2 },
    });
    await expect(idle).toHaveCount(0);
  }
  await act(target);
};

export const pressDecision = (page: Page, name: string): Promise<void> =>
  press(page, decisionPanel(page).getByRole("button", { name, exact: true }));

export const openManager = async (page: Page): Promise<Locator> => {
  await press(page, page.getByRole("button", { name: "Manager", exact: true }));
  const panel = page.getByTestId("broadcast-manager-panel");
  await expect(panel).toBeVisible();
  return panel;
};

export const openSubstitutions = async (page: Page): Promise<Locator> => {
  const manager = await openManager(page);
  await press(page, manager.getByRole("button", { name: "Substitution", exact: true }));
  const panel = page.getByTestId("substitution-panel");
  await expect(panel).toBeVisible();
  return panel;
};

/** Pitches thrown by the pitcher on the mound, as the scorebug tells it. */
export const pitchCount = async (page: Page): Promise<number> =>
  Number(/, (\d+) pitch/.exec((await scorebug(page).textContent()) ?? "")![1]);
