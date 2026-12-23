/**
 * Manager Mode in a game that the new engine plays, from the first pitch.
 *
 * The other specs of the "new-engine" project start their games the same way. Some load a save that
 * is too old to be carried over, which runs on today's engine whatever the switch says, so their
 * twins are here. Only that project runs this file (playwright.config.ts). In a game with the shift allowed the fielding manager is asked before the first pitch.
 */
import { expect, type Page, test } from "@playwright/test";

import {
  captureGameSignature,
  createMixedManagedSeason,
  importSaveFromFixture,
  importTeamsFixture,
  openSavesModal,
  pitchesKept,
  resetAppState,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

const panelOf = (page: Page) => page.getByTestId("manager-decision-panel");
const logOf = (page: Page) => page.getByTestId("play-by-play-log");
const secondsLeft = (page: Page) =>
  panelOf(page).getByRole("progressbar").getAttribute("aria-valuenow");

const showLog = (page: Page) => page.getByRole("button", { name: /expand play-by-play/i }).click();

/** A game that waits for its first decision: whether to play the shift. */
const startWithQuestion = async (page: Page, seed = "asked"): Promise<void> => {
  await page.addInitScript(() => {
    localStorage.setItem("managerDecisionValues", JSON.stringify({ defensiveShiftEnabled: true }));
  });
  await startGameViaPlayBall(page, {
    seed,
    managedTeam: "1",
    teamsFixture: "full-squad-teams.json",
  });
  await expect(panelOf(page)).toContainText(/shift/i, { timeout: 15_000 });
};

test.describe("Manager Mode on the new engine", () => {
  test("the game holds for a decision, and goes on once it is answered", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "0"));
    await page.clock.install();
    await startWithQuestion(page);
    await showLog(page);
    await page.clock.runFor(5_000);
    // The weather is announced before the game; nothing else happens until there is an answer.
    await expect(logOf(page).locator("[data-log-index]")).toHaveCount(1);
    await expect(logOf(page)).toContainText(/\d+ degrees, .*wind/);

    await panelOf(page)
      .getByRole("button", { name: /shift on/i })
      .click();
    await expect(logOf(page)).toContainText("Defensive shift deployed");
    await page.clock.runFor(5_000);
    await expect.poll(() => logOf(page).innerText()).toMatch(/ball 1|strike 1|out/i);
  });

  test("a decision nobody answers is skipped after ten seconds, not while paused", async ({
    page,
  }) => {
    await page.clock.install();
    await startWithQuestion(page);
    await page.getByTestId("pause-play-button").click();
    await expect(panelOf(page)).toContainText("timer paused");
    const left = await secondsLeft(page);
    await page.clock.runFor(30_000);
    expect(await secondsLeft(page)).toBe(left);

    await page.getByTestId("pause-play-button").click();
    await expect(panelOf(page)).toContainText("auto-skip");
    await page.clock.runFor(11_000);
    await expect(panelOf(page)).toHaveCount(0);
  });

  test("on a phone the game waits while Decision Tuning covers the decision", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.clock.install();
    await startWithQuestion(page);
    await page.getByRole("button", { name: /Decision Tuning/ }).click();
    await expect(panelOf(page)).toContainText("timer paused");
    const left = await secondsLeft(page);
    await page.clock.runFor(30_000);
    expect(await secondsLeft(page)).toBe(left);
    await page.keyboard.press("Escape");
    await expect(panelOf(page)).toContainText("auto-skip");
  });

  for (const { variant, bunt } of [
    { variant: "a", bunt: true },
    { variant: "b", bunt: false },
  ])
    test(`Decision Tuning goes back to the starting values of variant ${variant}`, async ({
      page,
    }) => {
      await page.addInitScript(
        (name) => localStorage.setItem("__blip_ab_decision_variant", name),
        variant,
      );
      await startGameViaPlayBall(page, { seed: "tuned", managedTeam: "0" });
      await page.getByTestId("manager-decision-tuning-toggle").click();
      const slider = page.getByTestId("manager-steal-min-pct-slider");
      const steal = page.getByTestId("steal-enabled-toggle");
      await slider.fill("80");
      await steal.uncheck();

      await page.getByTestId("manager-decision-tuning-reset").click();
      await page.getByTestId("manager-decision-tuning-reset-cancel").click();
      await expect(slider).toHaveValue("80");
      await page.getByTestId("manager-decision-tuning-reset").click();
      await page.getByTestId("manager-decision-tuning-reset-confirm").click();
      await expect(slider).toHaveValue("72");
      await expect(steal).toBeChecked();
      await expect(page.getByTestId("bunt-enabled-toggle")).toBeChecked({ checked: bunt });
    });

  test("pitchers and hitters change while a decision waits", async ({ page }) => {
    await page.clock.install();
    await startWithQuestion(page);
    await showLog(page);
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    const button = page.getByRole("button", { name: /^substitution$/i });

    await button.click();
    await page.getByRole("button", { name: /^change pitcher$/i }).click();
    await expect(logOf(page)).toContainText(/now pitching/);
    await button.click();
    await page.getByRole("button", { name: /^sub in$/i }).click();
    await expect(logOf(page)).toContainText(/ in for /);
    await expect(panelOf(page)).toContainText(/shift/i);

    // The hitter who left keeps a line under the one who came in.
    await page.getByTestId("team-tab-home").click();
    await expect(page.locator('[data-testid^="former-batter-row-"]')).toHaveCount(1);
  });

  test("a hidden tab gets a notification", { tag: "@chromium-only" }, async ({ page, context }) => {
    await context.grantPermissions(["notifications"]);
    const said: string[] = [];
    page.on("console", (message) => said.push(message.text()));
    await startWithQuestion(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await expect
      .poll(() =>
        said.some((line) => line.includes('showManagerNotification — kind="defensive_shift"')),
      )
      .toBe(true);
  });

  test("a whole game ends, with the score of its line score", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "0"));
    const problems: string[] = [];
    page.on("pageerror", (error) => problems.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(message.text());
    });
    await startGameViaPlayBall(page, { seed: "whole", teamsFixture: "full-squad-teams.json" });
    await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 75_000 });
    await waitForLogLines(page, 100);
    const rows = await page
      .getByTestId("scoreboard")
      .locator("tbody tr")
      .evaluateAll((teams) =>
        teams.map((team) => [...team.querySelectorAll("td")].map((cell) => cell.textContent)),
      );
    expect(rows).toHaveLength(2);
    for (const cells of rows) {
      // The name, the innings, a divider, runs, hits and errors. A half that wasn't played has none.
      const byInning = cells.slice(1, -4).map((runs) => Number(runs) || 0);
      expect(byInning.reduce((sum, runs) => sum + runs, 0)).toBe(Number(cells.at(-3)));
      expect(cells.at(-1)).toMatch(/^\d+$/);
    }
    expect(problems).toEqual([]);
  });

  test("a game that was over when the app closed counts at the next start", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "0"));
    await startGameViaPlayBall(page, { seed: "whole", teamsFixture: "full-squad-teams.json" });
    await expect(page.getByTestId("game-over-banner")).toBeVisible({ timeout: 75_000 });

    /** The documents of a collection on the disk, after `change` was made to them. */
    const onDisk = (collection: string, change: "read" | "uncount" | "clear" = "read") =>
      page.evaluate(
        async ([name, action]) => {
          const done = <T>(request: IDBRequest<T>) =>
            new Promise<T>((resolve, reject) => {
              request.onsuccess = () => resolve(request.result);
              request.onerror = () => reject(request.error);
            });
          const all = await indexedDB.databases();
          const found = all.find((db) =>
            new RegExp(`ballgame--\\d+--${name}$`).test(db.name ?? ""),
          );
          const db = await done(indexedDB.open(found!.name!));
          const docs = db.transaction("docs", "readwrite").objectStore("docs");
          if (action === "clear") await done(docs.clear());
          if (action === "uncount")
            for (const doc of await done(docs.getAll()))
              await done(docs.put({ ...doc, status: "final", updated: 1_000 }));
          const rows = await done(docs.getAll());
          db.close();
          return rows.map((row) => String(row.status ?? row.id));
        },
        [collection, change] as const,
      );
    await expect.poll(() => onDisk("engineGames"), { timeout: 20_000 }).toEqual(["settled"]);
    const counted = await onDisk("completedGames");
    expect(counted).toHaveLength(1);

    // As if the app had closed between storing the result and counting it.
    await page.goto("/help/");
    await onDisk("completedGames", "clear");
    expect(await onDisk("engineGames", "uncount")).toEqual(["final"]);
    await page.goto("/");
    await expect.poll(() => onDisk("completedGames"), { timeout: 20_000 }).toEqual(counted);
    await expect.poll(() => onDisk("engineGames")).toEqual(["settled"]);
  });

  test("the seed review-1 and the seed review-2 are different games", async ({ page }) => {
    const teams = ["ct_fixture_away_00", "ct_fixture_home_00"] as const;
    const opening = async (seed: string) => {
      await startGameViaPlayBall(page, { seed, teams });
      return captureGameSignature(page);
    };
    expect(await opening("review-1")).not.toEqual(await opening("review-2"));
  });

  test("the seed shown under the play-by-play starts the same game again", async ({ page }) => {
    const teams = ["ct_fixture_away_00", "ct_fixture_home_00"] as const;
    const opening = async (seed: string) => {
      await startGameViaPlayBall(page, { seed, teams });
      const signature = await captureGameSignature(page);
      const shown = await page.getByTestId("game-seed").innerText();
      return { signature, seed: shown.replace("Game seed: ", "") };
    };
    const first = await opening("review-1");
    expect(await opening(first.seed)).toEqual(first);
  });
});

test.describe("Trying the new engine by link", () => {
  test("the link turns it on with a card about each swing, and the button turns it off", async ({
    page,
  }) => {
    await page.goto("/exhibition/new?engine=today");
    await expect(page.getByTestId("play-ball-button")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Trying the new engine")).toHaveCount(0);

    await page.goto("/exhibition/new?engine=new");
    await expect(page.getByText("Trying the new engine")).toBeVisible();
    await expect(page).toHaveURL(/\/exhibition\/new$/);
    await page.goto("/");
    await startGameViaPlayBall(page, { seed: "bylink" });
    await expect(page.getByTestId("pitch-note")).toContainText(/Looked like a (strike|ball)/, {
      timeout: 30_000,
    });

    await page.goto("/exhibition/new");
    await page.getByTestId("engine-trial-off").click();
    await page.goto("/");
    await startGameViaPlayBall(page, { seed: "bylink" });
    await waitForLogLines(page, 3);
    await expect(page.getByTestId("pitch-note")).toHaveCount(0);
  });
});

test.describe("How hard each pitch was", () => {
  const SPEED = /^\d{2,3} mph [A-Z][a-z]+$/;

  for (const width of [320, 390, 1280])
    test(`Classic shows it next to the count, ${width} wide`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await startGameViaPlayBall(page, { seed: "speeds" });
      const last = page.getByTestId("last-pitch");
      await expect(last).toHaveText(SPEED, { timeout: 30_000 });
      const box = (await last.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    });

  test("today's engine, which has no speeds, shows none", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("_newEngine", "0"));
    await startGameViaPlayBall(page, { seed: "speeds" });
    await waitForLogLines(page, 5);
    await expect(page.getByTestId("last-pitch")).toHaveCount(0);
  });
});

test.describe("Saved games on the new engine", () => {
  test("a game has one save, which stays deleted until the player saves again", async ({
    page,
  }) => {
    await startGameViaPlayBall(page, { seed: "one-save" });
    await waitForLogLines(page, 5);
    await openSavesModal(page);
    const saves = page.getByTestId("saves-modal").getByTestId("load-save-button");
    await expect(saves).toHaveCount(1);
    await page.getByTestId("save-game-button").click();
    await expect(saves).toHaveCount(1);

    page.once("dialog", (dialog) => dialog.accept());
    await page
      .getByTestId("saves-modal")
      .getByRole("button", { name: /delete save/i })
      .click();
    await expect(saves).toHaveCount(0);
    // The game plays on behind the window, and must not bring its save back.
    const lines = page.locator("[data-log-index]");
    const played = await lines.count();
    await expect.poll(() => lines.count(), { timeout: 15_000 }).toBeGreaterThan(played + 3);
    await expect(saves).toHaveCount(0);

    await page.getByTestId("save-game-button").click();
    await expect(saves).toHaveCount(1);
  });
});

test.describe("League games on the new engine", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "0"));
    await resetAppState(page);
    await createMixedManagedSeason(page, { name: "Harbor Summer" });
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
  });

  test("a watched game counts, and its box score has the errors", async ({ page }) => {
    const id = page.url().split("/").pop()!;
    // After the last out this button takes the place of the one that leaves the game.
    const back = page.getByRole("button", { name: "Back to schedule" });
    await back.click({ timeout: 75_000 });
    await page.locator(`a[href*="${id}"]`).first().click();
    const lineScore = page.getByTestId("box-line-score");
    await expect(lineScore.getByRole("columnheader", { name: "Errors" })).toBeVisible();
    await expect(page.getByTestId("pitcher-results")).toBeVisible();
  });

  test("a game is kept by itself, also when the browser forgot where it was", async ({ page }) => {
    const address = page.url();
    await expect.poll(() => pitchesKept(page), { timeout: 30_000 }).toBeGreaterThan(10);
    await openSavesModal(page);
    const modal = page.getByTestId("saves-modal");
    await expect(modal).toContainText("Continue it from the schedule.");
    await expect(page.getByTestId("save-game-button")).toHaveCount(0);
    await expect(modal.getByTestId("load-save-button")).toHaveCount(0);

    await page.goto("/saves");
    await page.evaluate(() => {
      for (const key of Object.keys(localStorage))
        if (key.startsWith("seasonGame")) localStorage.removeItem(key);
    });
    await page.goto(address);
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    // The database may be a few pitches behind what the page had noted.
    expect(await pitchesKept(page)).toBeGreaterThan(5);
  });
});

test.describe("Games that were started on the old engine", () => {
  type Kept = {
    engineGame?: { stored: boolean };
    stateSnapshot: { state: { inning: number; score: [number, number]; pitchKey: number } };
  } | null;

  /** The game on the screen, as the page keeps it: a league game in one place, others in another. */
  const gameNow = (page: Page) =>
    page.evaluate<Kept>(`
      window.dispatchEvent(new Event("pagehide"));
      JSON.parse(
        sessionStorage.getItem("gameLeft") ??
          localStorage.getItem("seasonGameInProgress:" + localStorage.getItem("seasonGameWasLast")) ??
          "null",
      )
    `);
  const useNewEngine = (page: Page, on: boolean) =>
    page.evaluate((value) => localStorage.setItem("_newEngine", value), on ? "1" : "0");

  const oldSavesLeft = (page: Page) =>
    page.evaluate(async () => {
      const done = <T>(request: IDBRequest<T>) =>
        new Promise<T>((resolve, reject) => {
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
        });
      const all = await indexedDB.databases();
      const { name } = all.find((db) => /^rxdb-dexie-ballgame--\d+--saves$/.test(db.name ?? ""))!;
      const db = await done(indexedDB.open(name!));
      const docs = await done(db.transaction("docs").objectStore("docs").getAll());
      db.close();
      return docs.filter((doc) => !Number(doc._deleted)).length;
    });

  const EIGHTH_OR_LATER = /Boston Pioneers vs Portland Dynamo · Inning (8|9|1\d)/;

  /** An old save of the eighth inning, with 3 to 4 on the scoreboard. */
  const expectSavedGameGoesOn = async (page: Page) => {
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    // The game before it is on this engine too, and stays on screen until this one is there.
    await expect
      .poll(async () => (await gameNow(page))?.stateSnapshot.state.inning)
      .toBeGreaterThanOrEqual(8);
    const { engineGame, stateSnapshot } = (await gameNow(page))!;
    expect(engineGame).toBeDefined();
    const { score } = stateSnapshot.state;
    expect(score[0]).toBeGreaterThanOrEqual(3);
    expect(score[1]).toBeGreaterThanOrEqual(4);
    await waitForLogLines(page, 3);
  };

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("speed", "1200"));
    await resetAppState(page);
  });

  test("an old save from a file goes on here, and stays one save", async ({ page }) => {
    await importTeamsFixture(page, "pr-regression-teams.json");
    await startGameViaPlayBall(page, { seed: "before-import" });
    await importSaveFromFixture(page, "pr-regression-inning8-save.json");
    await expectSavedGameGoesOn(page);

    await page.goto("/saves");
    await expect(page.getByText(EIGHTH_OR_LATER)).toHaveCount(1);
  });

  test("a save moves by itself when the app was updated", async ({ page }) => {
    await useNewEngine(page, false);
    await importTeamsFixture(page, "pr-regression-teams.json");
    await startGameViaPlayBall(page, { seed: "before-import" });
    await importSaveFromFixture(page, "pr-regression-inning8-save.json");
    await expect.poll(async () => (await gameNow(page))?.stateSnapshot.state.inning).toBe(8);
    expect((await gameNow(page))?.engineGame).toBeUndefined();
    expect(await oldSavesLeft(page)).toBeGreaterThan(0);

    await useNewEngine(page, true);
    // A save that was used just now stays, because another tab may still be playing it.
    await page.clock.setSystemTime(Date.now() + 60 * 60 * 1000);
    await page.goto("/saves");
    await page.evaluate(() => sessionStorage.clear());
    await page.reload();
    await expect.poll(() => oldSavesLeft(page), { timeout: 15_000 }).toBe(0);
    await page.reload();
    const row = page.getByRole("listitem").filter({ hasText: EIGHTH_OR_LATER });
    await row.getByTestId("load-save-button").click();
    await expectSavedGameGoesOn(page);
  });

  test("a league game goes on from the pitch where it was left", async ({ page }) => {
    await useNewEngine(page, false);
    await createMixedManagedSeason(page, { name: "Harbor Summer" });
    await page.getByTestId("simulate-day-button").click();
    await page.getByTestId("watch-next-game-button").click();
    await expect.poll(() => pitchesKept(page), { timeout: 40_000 }).toBeGreaterThan(5);
    const left = (await gameNow(page))!;
    expect(left.engineGame).toBeUndefined();

    await useNewEngine(page, true);
    await page.reload();
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 15_000 });
    await expect.poll(async () => !!(await gameNow(page))?.engineGame).toBe(true);
    expect(await pitchesKept(page)).toBeGreaterThanOrEqual(left.stateSnapshot.state.pitchKey);
    await waitForLogLines(page, 3);
  });
});
