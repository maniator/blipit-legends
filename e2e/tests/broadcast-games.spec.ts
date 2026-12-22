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
 *
 * What these games cannot show: whether a result appeared too early (presentation.test.tsx and
 * Director.test.ts check that), what the picture looks like, or anything about Safari.
 */
test.use({ launchOptions: SOFTWARE_3D });
// One retry only: three tries at a game that runs out of time would hold up the whole run.
test.describe.configure({ timeout: 1_800_000, retries: 1 });
// The picture is blank here, and recording it slows a game by a third.
test.use({ video: "off", trace: "off" });

/** What the in-page watcher saw while the game ran. */
interface Watched {
  problems: string[];
  decisions: string[];
  /** What a busy manager did besides answering. */
  extras: string[];
}

/** Game time without any news. The seventh-inning stretch is the longest real wait, under a minute. */
const LONGEST_QUIET_MS = 100_000;
const STOPPED = "the game stopped moving";

/** Watches the page on every tick, and answers each decision with the next button along. */
const watchGame = async (page: Page, busy = false): Promise<void> => {
  await page.addInitScript(
    ([quiet, busy, stopped]) => {
      localStorage.setItem("_e2eNoInningPause", "1");
      const watched: Watched = { problems: [], decisions: [], extras: [] };
      Object.assign(window, { watched });
      const report = (problem: string) => {
        if (!watched.problems.includes(problem)) watched.problems.push(problem);
      };
      const find = (id: string) => document.querySelector<HTMLElement>(`[data-testid="${id}"]`);
      let asked: Element | null = null;
      let working = false;

      const click = (selector: string, text = "") =>
        [...document.querySelectorAll<HTMLElement>(selector)]
          .find((element) => element.textContent?.includes(text) && !element.matches(":disabled"))
          ?.click();
      const until = async (ready: () => unknown) => {
        for (let tries = 0; tries < 3000 && !ready(); tries++) {
          await new Promise((done) => setTimeout(done, 10));
        }
        if (!ready()) report(`a wait never ended: ${ready}`);
      };
      /** Makes a change through the same controls a viewer has, while the decision waits. */
      const substitute = async (change: string) => {
        const opener = '[aria-label="Substitution"]';
        const in3D = find("broadcast-stage") !== null;
        if (in3D) click("button", "Manager");
        await until(() => document.querySelector(opener));
        click(opener);
        await until(() => find("substitution-panel"));
        click('[data-testid="substitution-panel"] button', change);
        await until(() => !find("substitution-panel"));
        if (in3D) click("button", "Manager");
        watched.extras.push(change);
      };
      const CHANGES = ["Sub In", "Change Pitcher"];
      const answer = async (turn: number) => {
        const away = turn === 4 && find("broadcast-stage") !== null;
        const turnTo = (view: string) =>
          document.querySelector<HTMLElement>(`[data-testid="view-switcher"] ${view}`)?.click();
        const change = CHANGES[watched.extras.length];
        if (change && turn === watched.extras.length + 2) {
          await substitute(change);
          // The change is acted out first. The decision, if it still stands, then comes back.
          asked = null;
          return;
        }
        if (away) {
          turnTo("label:first-of-type input");
          await until(() => find("scoreboard") && find("manager-decision-panel"));
        }
        const waiting = find("manager-decision-panel");
        const buttons = [...(waiting?.querySelectorAll("button") ?? [])];
        if (!buttons.length) return report("a decision went away before it was answered");
        asked = waiting;
        const chosen = buttons[watched.decisions.length % buttons.length];
        watched.decisions.push(chosen.textContent ?? "");
        const answeredAt = performance.now();
        chosen.click();
        // An answer counts at once. Ten seconds later the game would have passed on it by itself.
        await until(() => !waiting?.isConnected || !waiting.contains(chosen));
        if (performance.now() - answeredAt > 5_000) report("a decision ignored its button");
        if (away) {
          watched.extras.push("Answer in Classic");
          turnTo("label:last-of-type input");
          await until(() => find("broadcast-stage")?.dataset.ready === "true");
        }
      };
      let page = "";
      let changed = performance.now();
      let scores = [0, 0];
      setInterval(() => {
        // Everything that moves the story on shows in the scorebug or the play-by-play.
        const seen = `${find("broadcast-scorebug")?.textContent}${find("play-by-play-log")?.childElementCount}`;
        if (seen !== page || find("game-over-banner")) {
          page = seen;
          changed = performance.now();
        }
        const ready = find("broadcast-stage")?.dataset.ready === "true";
        const playing = ready || find("scoreboard");
        if (playing && performance.now() - changed > quiet) report(stopped);
        if (find("broadcast-unavailable")) report("3D gave up");
        if (ready) {
          const shown = [0, 1].map((team) => Number(find(`bug-score-${team}`)?.textContent || NaN));
          if (shown.some(Number.isNaN)) report("the scorebug disappeared");
          else {
            if (shown.some((runs, team) => runs < scores[team])) report("a score went down");
            if (shown[0] !== scores[0] && shown[1] !== scores[1])
              report("both scores moved at once");
            scores = shown;
          }
        }
        const panel = find("manager-decision-panel");
        if (working) return;
        if (!panel) asked = null;
        else if (panel !== asked) {
          asked = panel;
          working = true;
          void answer(busy ? watched.decisions.length : -1).finally(() => (working = false));
        }
      }, 20);
    },
    [LONGEST_QUIET_MS, busy, STOPPED] as const,
  );
};

const readLog = (page: Page): Promise<string[]> =>
  page
    .getByTestId("play-by-play-log")
    .locator("[data-log-index]")
    .evaluateAll((lines) => lines.map((line) => line.textContent ?? ""));

/** Opens the play-by-play if the page starts with it closed. */
const openLog = async (page: Page): Promise<void> => {
  const toggle = page.getByRole("button", { name: /(expand|collapse) play-by-play/i });
  await expect(toggle).toBeVisible();
  if (/expand/i.test((await toggle.getAttribute("aria-label")) ?? "")) await toggle.click();
};

/** Plays to the end, or stops at the first problem. Both views end on the same line score. */
const finishGame = async (page: Page, crashes: string[]) => {
  await openLog(page);
  const readWatched = () =>
    page.evaluate(() => (window as unknown as { watched: Watched }).watched);
  const over = page.getByTestId("game-over-banner");
  await expect(async () => {
    const failed = crashes.length > 0 || (await readWatched()).problems.length > 0;
    expect(failed || (await over.isVisible())).toBe(true);
  }).toPass({ timeout: 1_200_000, intervals: [1000] });
  const watched = await readWatched();
  expect([...crashes, ...watched.problems]).toEqual([]);
  const score = await page.getByTestId("scoreboard").innerText();
  return { ...watched, score, log: await readLog(page) };
};

const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 800 }, hasTouch: false, isMobile: false },
};

const GAMES: {
  screen: keyof typeof SCREENS;
  pacing: string;
  seed: string;
  managedTeam?: "0" | "1";
  /** Makes substitutions and switches view along the way. */
  busy?: boolean;
  watching?: "seat" | "radio";
}[] = [
  { screen: "phone", pacing: "fast", seed: "phone1" },
  { screen: "phone", pacing: "instant", seed: "phone2", managedTeam: "0" },
  { screen: "tablet", pacing: "brisk", seed: "tablet1" },
  { screen: "tablet", pacing: "fast", seed: "tablet2", managedTeam: "1", busy: true },
  // This seed froze for good on a real computer, at the start of the bottom of the 1st.
  { screen: "desktop", pacing: "realistic", seed: "1ru62ex" },
  { screen: "desktop", pacing: "brisk", seed: "desktop2", managedTeam: "0" },
  { screen: "phone", pacing: "fast", seed: "seat1", managedTeam: "1", watching: "seat" },
  { screen: "phone", pacing: "fast", seed: "radio1", managedTeam: "0", watching: "radio" },
  { screen: "desktop", pacing: "realistic", seed: "radio2", watching: "radio" },
  { screen: "desktop", pacing: "instant", seed: "desktop3" },
  { screen: "phone", pacing: "realistic", seed: "phone3", managedTeam: "1" },
];

for (const { screen, pacing, seed, managedTeam, busy = false, watching = "tv" } of GAMES) {
  const role = busy ? "managed with changes" : managedTeam ? "managed" : "watched";
  const how = `${role}${watching === "tv" ? "" : `, ${watching}`}`;
  test.describe(`Complete 3D game on a ${screen}`, { tag: "@desktop-only" }, () => {
    test.use(SCREENS[screen]);

    test(`${how}, ${pacing}`, async ({ page, browser, baseURL }) => {
      const manager = (managed: boolean) =>
        localStorage.setItem("managerMode", JSON.stringify(managed));
      const teamsFixture = busy ? "full-squad-teams.json" : undefined;
      const setup = { seed, managedTeam, teamsFixture };
      const crashes: string[] = [];
      page.on("pageerror", (error) => crashes.push(error.message));

      await enter3D(page, { pacing, watching });
      await fastForward(page);
      await page.addInitScript(manager, Boolean(managedTeam));
      await watchGame(page, busy);
      await startGameIn3D(page, setup);
      const shown = await finishGame(page, crashes);
      await expect(page.getByTestId("broadcast-final")).toBeVisible();
      // The finished page would go on competing with Classic for the processor.
      await page.close();

      const context = await browser.newContext({ baseURL });
      const classic = await context.newPage();
      classic.on("pageerror", (error) => crashes.push(`Classic: ${error.message}`));
      await fastForward(classic);
      await classic.addInitScript(manager, Boolean(managedTeam));
      await classic.addInitScript(() => localStorage.setItem("speed", "150"));
      await watchGame(classic, busy);
      await startGameViaPlayBall(classic, setup);
      const expected = await finishGame(classic, crashes);
      await context.close();

      expect(shown.log.length).toBeGreaterThan(50);
      expect(shown.log).toEqual(expected.log);
      expect(shown.decisions).toEqual(expected.decisions);
      expect(shown.score).toEqual(expected.score);
      const changes = busy ? ["Sub In", "Change Pitcher"] : [];
      expect(expected.extras).toEqual(changes);
      expect(shown.extras).toEqual(busy ? [...changes, "Answer in Classic"] : []);
      if (managedTeam) expect(shown.decisions.length).toBeGreaterThan(0);
    });
  });
}
