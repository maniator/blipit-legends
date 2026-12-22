import { expect, type Page, test } from "@playwright/test";

import {
  enter3D,
  fastForward,
  SOFTWARE_3D,
  startGameIn3D,
  startGameViaPlayBall,
} from "../utils/helpers";

/**
 * Complete games in 3D, first pitch to final out, on a phone, a tablet and a desktop. Each one
 * must tell exactly the story Classic tells for the same seed, at every speed, watched or managed.
 */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 1_200_000 });

/** What the in-page watcher saw while the game ran. */
interface Watched {
  problems: string[];
  decisions: string[];
  /** Presses of "Next big moment". */
  skips: number;
}

/** Game time without any news. The seventh-inning stretch is the longest real wait, under a minute. */
const LONGEST_QUIET_MS = 180_000;

/** Game time watched after each stop before skipping on. */
const WATCHED_MS = 4_000;

/**
 * Watches the page on every tick, and answers each decision with the next button along. With
 * `skips`, it asks for the next big moment again and again.
 */
const watchGame = async (page: Page, skips = false): Promise<void> => {
  await page.addInitScript(
    ({ quiet, skips, pause }) => {
      localStorage.setItem("_e2eNoInningPause", "1");
      const watched: Watched = { problems: [], decisions: [], skips: 0 };
      Object.assign(window, { watched });
      const report = (problem: string) => {
        if (!watched.problems.includes(problem)) watched.problems.push(problem);
      };
      const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      let asked: Element | null = null;
      let page = "";
      let changed = performance.now();
      let scores = [0, 0];
      let live = performance.now();
      let hidden = 0;
      setInterval(() => {
        // Everything that moves the story on shows in the scorebug or the play-by-play.
        const seen = `${find("broadcast-scorebug")?.textContent}${find("play-by-play-log")?.childElementCount}`;
        if (seen !== page || find("broadcast-final")) {
          page = seen;
          changed = performance.now();
        }
        const ready = find("broadcast-stage")?.dataset.ready === "true";
        if (ready && performance.now() - changed > quiet) report("the game stopped moving");
        if (find("broadcast-stage")?.dataset.ready === "true") {
          const shown = [0, 1].map((team) => Number(find(`bug-score-${team}`)?.textContent ?? NaN));
          if (shown.some(Number.isNaN)) report("the scorebug disappeared");
          else {
            if (shown.some((runs, team) => runs < scores[team])) report("a score went down");
            if (shown[0] !== scores[0] && shown[1] !== scores[1])
              report("both scores moved at once");
            scores = shown;
          }
        }
        const panel = find("manager-decision-panel");
        const skipping = find("skip-bar") !== null;
        if (skipping) live = performance.now();
        // One tick is the page noticing the decision.
        hidden = panel && skipping ? hidden + 1 : 0;
        if (hidden > 1) report("a decision came up and the skipping went on");
        const skip = find("broadcast-skip-ahead") as HTMLButtonElement | null;
        if (
          skips &&
          ready &&
          !panel &&
          skip &&
          !skip.disabled &&
          performance.now() - live > pause
        ) {
          watched.skips++;
          skip.click();
          return;
        }
        if (!panel) asked = null;
        else if (panel !== asked) {
          asked = panel;
          const buttons = [...panel.querySelectorAll("button")];
          const chosen = buttons[watched.decisions.length % buttons.length];
          watched.decisions.push(chosen.textContent ?? "");
          chosen.click();
        }
      }, 20);
    },
    { quiet: LONGEST_QUIET_MS, skips, pause: WATCHED_MS },
  );
};

const readLog = (page: Page): Promise<string[]> =>
  page
    .getByTestId("play-by-play-log")
    .locator("[data-log-index]")
    .evaluateAll((lines) => lines.map((line) => line.textContent ?? ""));

/** Opens the play-by-play if the page starts with it closed. */
const openLog = async (page: Page): Promise<void> => {
  const toggle = page.getByRole("button", { name: /expand play-by-play/i });
  if (await toggle.isVisible()) await toggle.click();
};

const finishGame = async (page: Page, finished: string): Promise<Watched & { log: string[] }> => {
  await openLog(page);
  const readWatched = () =>
    page.evaluate(() => (window as unknown as { watched: Watched }).watched);
  const final = page.getByTestId(finished).filter({ hasText: "FINAL" });
  await expect(async () => {
    const stopped = (await readWatched()).problems.includes("the game stopped moving");
    expect(stopped || (await final.isVisible())).toBe(true);
  }).toPass({ timeout: 900_000, intervals: [1000] });
  const watched = await readWatched();
  expect(watched.problems).toEqual([]);
  return { ...watched, log: await readLog(page) };
};

const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false },
};

const GAMES = [
  { screen: "phone", pacing: "fast", seed: "phone1", managedTeam: undefined },
  { screen: "phone", pacing: "instant", seed: "phone2", managedTeam: "0" },
  { screen: "tablet", pacing: "brisk", seed: "tablet1", managedTeam: undefined },
  { screen: "tablet", pacing: "fast", seed: "tablet2", managedTeam: "1" },
  // This seed froze for good on a real computer, at the start of the bottom of the 1st.
  { screen: "desktop", pacing: "realistic", seed: "1ru62ex", managedTeam: undefined },
  { screen: "desktop", pacing: "brisk", seed: "desktop2", managedTeam: "0" },
  { screen: "phone", pacing: "realistic", seed: "skip1", managedTeam: undefined, skips: true },
  { screen: "phone", pacing: "brisk", seed: "skip2", managedTeam: "0", skips: true },
  { screen: "desktop", pacing: "fast", seed: "skip3", managedTeam: "1", skips: true },
] as const;

for (const { screen, pacing, seed, managedTeam, ...rest } of GAMES) {
  const skips = "skips" in rest;
  const how = `${managedTeam ? "managed" : "watched"}${skips ? " by big moments" : ""}`;
  test.describe(`Complete 3D game on a ${screen}`, { tag: "@desktop-only" }, () => {
    test.use(SCREENS[screen]);

    test(`${how}, ${pacing}`, async ({ page, browser, baseURL }) => {
      const manager = (managed: boolean) =>
        localStorage.setItem("managerMode", JSON.stringify(managed));
      const crashes: string[] = [];
      page.on("pageerror", (error) => crashes.push(error.message));

      await enter3D(page, { pacing });
      await fastForward(page);
      await page.addInitScript(manager, Boolean(managedTeam));
      await watchGame(page, skips);
      await startGameIn3D(page, { seed, managedTeam });
      const shown = await finishGame(page, "broadcast-final");

      const context = await browser.newContext({ baseURL });
      const classic = await context.newPage();
      await fastForward(classic);
      await classic.addInitScript(manager, Boolean(managedTeam));
      await classic.addInitScript(() => localStorage.setItem("speed", "150"));
      await watchGame(classic);
      await startGameViaPlayBall(classic, { seed, managedTeam });
      const expected = await finishGame(classic, "scoreboard");
      await context.close();

      if (skips) expect(shown.skips).toBeGreaterThan(1);
      expect(crashes).toEqual([]);
      expect(shown.log.length).toBeGreaterThan(50);
      expect(shown.log).toEqual(expected.log);
      expect(shown.decisions).toEqual(expected.decisions);
      if (managedTeam) expect(shown.decisions.length).toBeGreaterThan(0);
    });
  });
}
