import { expect, type Page, test } from "@playwright/test";

import {
  decisionPanel,
  decisionText,
  loadScenario,
  openIn,
  openManager,
  openSubstitutions,
  pitchCount,
  playByPlay,
  playOn,
  playToDecision,
  press,
  pressDecision,
  scorebug,
  secondsLeft,
  skipPlayButton,
} from "../utils/broadcastManager";
import { createAutogenSeason, SOFTWARE_3D, waitForPicture } from "../utils/helpers";

/** Manager Mode's switches, substitutions and alerts in 3D, held against the Classic view. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const SHIFT = { question: "shift" } as const;
const STEAL = { question: "steal", state: { inning: 5 } } as const;
const QUIET = {
  state: {
    inning: 3,
    inningRuns: [
      [0, 2],
      [3, 0],
    ],
    baseLayout: [0, 0, 0],
    baseRunnerIds: [null, null, null],
    outs: 0,
  },
};

const switchTo = async (page: Page, view: "Classic" | "3D"): Promise<void> => {
  await page.getByRole("radio", { name: new RegExp(view) }).check({ force: true });
  await expect(
    view === "3D"
      ? page.locator('[data-testid="broadcast-stage"][data-ready="true"]')
      : page.getByTestId("scoreboard"),
  ).toBeVisible({ timeout: 60_000 });
};
const stored = (page: Page, key: string) =>
  page.evaluate((name) => JSON.parse(localStorage.getItem(name) ?? "null"), key);
const setHidden = (page: Page, hidden: boolean) =>
  page.evaluate((value) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
    document.dispatchEvent(new Event("visibilitychange"));
  }, hidden);

test.describe("3D Manager Mode controls", { tag: "@desktop-only" }, () => {
  test("offers every control Classic does", async ({ page }) => {
    const controls = () =>
      page.evaluate(() => {
        const toggle = document.querySelector('[data-testid="manager-mode-toggle"]')!;
        const tuning = document.querySelector('[data-testid="manager-decision-tuning-panel"]')!;
        let scope = toggle.parentElement!;
        while (!scope.contains(tuning)) scope = scope.parentElement!;
        const all = [...scope.querySelectorAll("input, select, button, [data-testid]")];
        const first = all.findIndex((element) => element === toggle);
        return all
          .slice(first)
          .map((element) =>
            [
              element.tagName,
              element.getAttribute("data-testid"),
              element.getAttribute("aria-label"),
              element.tagName === "SELECT" || element.tagName === "BUTTON"
                ? element.textContent
                : "",
            ].join("|"),
          );
      });
    await openIn(page, "classic");
    await loadScenario(page, SHIFT);
    await page.getByRole("button", { name: "Substitution", exact: true }).click();
    await page.getByTestId("manager-decision-tuning-toggle").click();
    const classic = await controls();
    expect(classic.length).toBeGreaterThan(20);
    await switchTo(page, "3D");
    const panel = await openManager(page);
    await panel.getByRole("button", { name: "Substitution", exact: true }).click();
    await panel.getByTestId("manager-decision-tuning-toggle").click();
    expect(await controls()).toEqual(classic);
  });

  test("team, strategy and tuning changes hold in both views", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, QUIET);
    const panel = await openManager(page);
    await panel.getByTestId("strategy-button").click();
    await panel.getByRole("button", { name: /^Power/ }).click();
    await panel.getByLabel("Team").selectOption({ label: "Locals" });
    await panel.getByTestId("manager-decision-tuning-toggle").click();
    await panel.getByTestId("manager-steal-min-pct-slider").fill("80");
    await panel.getByTestId("bunt-enabled-toggle").uncheck();
    expect(await stored(page, "strategy")).toBe("power");
    expect(await stored(page, "managedTeam")).toBe(1);
    expect(await stored(page, "managerDecisionValues")).toMatchObject({
      stealMinOfferPct: 80,
      buntEnabled: false,
    });
    await switchTo(page, "Classic");
    await expect(page.getByTestId("strategy-button")).toHaveText(/Power/);
    await expect(page.locator("select", { hasText: "VisitorsLocals" })).toHaveValue("1");
  });

  for (const [name, width, height] of [
    ["upright", 412, 915],
    ["small", 320, 568],
    ["sideways", 844, 390],
  ] as const) {
    test(`on a phone held ${name}, the strategies are a sheet that fits`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openIn(page, "broadcast");
      await loadScenario(page, QUIET);
      const panel = await openManager(page);
      await panel.getByTestId("strategy-button").click();
      const sheet = page.getByTestId("strategy-sheet");
      const choices = sheet.getByRole("group", { name: "Strategy" }).getByRole("button");
      await expect(choices).toHaveCount(5);
      // Slid in, it ends at the bottom of the screen with every strategy in view.
      await expect
        .poll(async () => {
          const box = (await sheet.boundingBox())!;
          return [box.x, Math.round(box.width), Math.round(box.y + box.height)];
        })
        .toEqual([0, width, height]);
      await expect(choices.first()).toBeInViewport({ ratio: 0.99 });
      await expect(choices.last()).toBeInViewport({ ratio: 0.99 });
      await choices.last().click();
      await expect(sheet).toBeHidden();
      await expect(panel.getByTestId("strategy-button")).toHaveText(/Power/);
    });
  }

  test("a kind of decision is offered once it is switched on", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, { ...QUIET, managedTeam: 1 });
    // Off by default, so the at-bat simply starts.
    await expect.poll(() => pitchCount(page), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect(decisionPanel(page)).toHaveCount(0);
    const panel = await openManager(page);
    await panel.getByTestId("manager-decision-tuning-toggle").click();
    await panel.getByTestId("defensive-shift-enabled-toggle").check();
    await playToDecision(page);
    await expect(decisionPanel(page)).toContainText("Shift the infield?");
  });

  test("turning Manager Mode off lets a waiting game go on, and on again asks", async ({
    page,
  }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    const panel = await openManager(page);
    await panel.getByTestId("manager-mode-toggle").uncheck();
    await expect(decisionPanel(page)).toHaveCount(0);
    await expect.poll(() => pitchCount(page), { timeout: 30_000 }).toBeGreaterThan(0);
    await panel.getByTestId("manager-mode-toggle").check();
    await expect(panel.getByRole("button", { name: "Substitution", exact: true })).toBeVisible();
    await playToDecision(page);
  });

  test("a waiting decision survives changing the view", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    const asked = await decisionText(page);
    await switchTo(page, "Classic");
    expect(await decisionText(page)).toBe(asked);
    await switchTo(page, "3D");
    await expect(decisionPanel(page)).toBeVisible();
    expect(await decisionText(page)).toBe(asked);
    await pressDecision(page, "Yes, steal!");
    expect((await playOn(page, 1)).lines[0]).toMatch(/steal/i);
  });

  test("a watched league game shows no manager controls", async ({ page }) => {
    await openIn(page, "broadcast");
    await createAutogenSeason(page);
    await page.getByTestId("season-nav-schedule").click();
    await page.locator("[data-testid^='watch-game-']").first().click();
    await waitForPicture(page);
    await expect(page.getByRole("button", { name: "Manager", exact: true })).toHaveCount(0);
    await press(page, page.getByRole("button", { name: "Simulation", exact: true }));
    await expect(page.getByTestId("manager-decision-tuning-container")).toBeVisible();
    await expect(page.getByTestId("manager-mode-toggle")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Substitution", exact: true })).toHaveCount(0);
  });

  for (const watching of ["tv", "radio"]) {
    test(`a managed league game offers no other team (${watching})`, async ({ page }) => {
      await openIn(page, "broadcast");
      await page.addInitScript((way) => {
        const settings = JSON.parse(localStorage.getItem("broadcastSettings")!);
        localStorage.setItem("broadcastSettings", JSON.stringify({ ...settings, watching: way }));
      }, watching);
      await createAutogenSeason(page, { manage: true });
      await page.getByTestId("season-nav-schedule").click();
      await page.locator("[data-testid^='play-game-']").first().click();
      if (watching === "tv") await waitForPicture(page);
      await expect(scorebug(page)).toBeVisible({ timeout: 60_000 });
      const panel = await openManager(page);
      await expect(panel.getByTestId("managed-team-name")).toHaveText(/\S/);
      await expect(panel.getByRole("combobox", { name: "Team" })).toHaveCount(0);
    });
  }
});

test.describe("3D substitutions", { tag: "@desktop-only" }, () => {
  test("skipping the play ends the wait, even while paused", async ({ page }) => {
    await openIn(page, "broadcast", "realistic");
    await loadScenario(page, QUIET);
    await expect(skipPlayButton(page)).toBeEnabled({ timeout: 30_000 });
    await press(page, page.getByRole("button", { name: "Pause", exact: true }));
    const panel = await openSubstitutions(page);
    await expect(page.getByTestId("substitution-wait")).toBeVisible();
    await press(page, skipPlayButton(page));
    await expect(page.getByTestId("substitution-wait")).toHaveCount(0);
    await expect(panel.getByRole("button", { name: "Sub In" })).toBeEnabled();
  });

  for (const [how, close] of [
    ["its own button", (page: Page) => page.getByLabel("Close substitution panel").click()],
    ["the manager panel", (page: Page) => page.getByLabel("Close manager").click()],
  ] as const) {
    test(`closing with ${how} and no change lets the game go on`, async ({ page }) => {
      await openIn(page, "broadcast");
      await loadScenario(page, QUIET);
      await openSubstitutions(page);
      await expect(skipPlayButton(page)).toBeDisabled({ timeout: 60_000 });
      const before = await pitchCount(page);
      await close(page);
      await expect(page.getByTestId("substitution-panel")).toHaveCount(0);
      await expect.poll(() => pitchCount(page), { timeout: 30_000 }).toBeGreaterThan(before);
      expect((await playByPlay(page)).join()).not.toContain(" in for ");
    });
  }

  test("a player who left cannot return", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    await press(page, page.getByRole("button", { name: "Pause", exact: true }));
    await pressDecision(page, "Skip");
    let panel = await openSubstitutions(page);
    await panel.getByLabel("Player to replace").selectOption({ label: "9. I. Diaz (DH)" });
    await panel.getByLabel("Bench player to bring in").selectOption({ label: "J. Lee (LF)" });
    await panel.getByRole("button", { name: "Sub In" }).click();
    await expect(panel).toHaveCount(0);
    await press(page, page.getByRole("button", { name: "Resume", exact: true }));
    await expect(page.getByTestId("log-panel")).toContainText("J. Lee");
    await page.getByRole("button", { name: "Substitution", exact: true }).click();
    panel = page.getByTestId("substitution-panel");
    await expect(panel.getByLabel("Player to replace")).toContainText("9. J. Lee (LF)");
    await expect(panel.getByLabel("Bench player to bring in").locator("option")).toHaveText([
      "K. Patel (DH)",
    ]);
  });

  test("the hitter picked from the list is the one who bats", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page);
    await decisionPanel(page).getByTestId("pinch-hitter-select").selectOption("vis_ph2");
    await pressDecision(page, "Send up pinch hitter");
    await expect(scorebug(page)).toContainText("K. Patel batting", { timeout: 30_000 });
  });

  for (const [width, height] of [
    [1280, 800],
    [390, 664],
    [852, 393],
  ]) {
    test(`a pinch runner takes over the base at ${width}x${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openIn(page, "broadcast");
      await loadScenario(page);
      await expect(decisionPanel(page)).toBeVisible();
      const panel = await openSubstitutions(page);
      const runner = panel.getByLabel("Runner to replace");
      await expect(runner.locator("option")).toHaveText([/2nd: A\. Torres/]);
      await panel
        .getByLabel("Bench player to run")
        .selectOption({ label: "K. Patel (DH), speed 0" });
      // The panel scrolls inside the manager's own list here, never as a strip of its own.
      await expect(panel).toHaveCSS("position", "static");
      const send = panel.getByRole("button", { name: "Send In to Run" });
      await expect(send).toBeEnabled({ timeout: 60_000 });
      await send.click();
      await expect(panel).toHaveCount(0);
      const card = page.getByTestId("broadcast-graphic");
      await expect(card).toContainText("Pinch runner", { timeout: 30_000 });
      // Whatever the size, the one who sent the runner in gets to see it.
      await expect(card).toBeVisible();
      await expect(card).toContainText("Now running");
      await expect(card).toContainText("Torres at second");
      if (!(await page.getByTestId("broadcast-manager-panel").isVisible())) await openManager(page);
      await press(page, page.getByRole("button", { name: "Substitution", exact: true }));
      await expect(runner).toContainText("2nd: K. Patel", { timeout: 30_000 });
    });
  }

  // Classic takes any number of changes while paused.
  test("several changes can be made while paused", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    await press(page, page.getByRole("button", { name: "Pause", exact: true }));
    await pressDecision(page, "Skip");
    const panel = await openSubstitutions(page);
    await panel.getByRole("button", { name: "Sub In" }).click();
    await page.getByRole("button", { name: "Substitution", exact: true }).click();
    await expect(panel.getByRole("button", { name: "Change Pitcher" })).toBeEnabled();
    await panel.getByRole("button", { name: "Change Pitcher" }).click();
    await expect(scorebug(page)).toBeVisible();
  });

  test("changing another hitter keeps the waiting decision", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    const panel = await openSubstitutions(page);
    await panel.getByLabel("Player to replace").selectOption({ label: "9. I. Diaz (DH)" });
    await panel.getByRole("button", { name: "Sub In" }).click();
    await expect(panel).toHaveCount(0);
    await expect(page.getByText("Steal attempt from 1st base?")).toBeVisible();
    await pressDecision(page, "Yes, steal!");
    expect((await playOn(page, 2)).lines[1]).toMatch(/steal/i);
  });
});

test.describe("3D decision timer and alerts", { tag: "@desktop-only" }, () => {
  const expectTimerHeld = async (page: Page) => {
    await expect(decisionPanel(page)).toContainText("timer paused");
    const left = await secondsLeft(page);
    await page.waitForTimeout(3000);
    expect(await secondsLeft(page)).toBe(left);
  };

  test("a hidden page holds the timer", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, SHIFT);
    await expect(decisionPanel(page)).toBeVisible();
    await setHidden(page, true);
    await expectTimerHeld(page);
    await setHidden(page, false);
    await expect(decisionPanel(page)).toHaveCount(0, { timeout: 15_000 });
  });

  test("radio on a locked phone waits for a decision and says so", async ({ page }) => {
    await page.addInitScript(() => {
      const settings = { watching: "radio", pacing: "fast", muted: { booth: true } };
      localStorage.setItem("broadcastSettings", JSON.stringify(settings));
    });
    await openIn(page, "broadcast");
    await loadScenario(page, SHIFT);
    await expect(decisionPanel(page)).toBeVisible();
    await setHidden(page, true);
    const onLockScreen = () => page.evaluate(() => navigator.mediaSession.metadata?.artist);
    await expect.poll(onLockScreen).toBe("Your call: shift?");
    await expectTimerHeld(page);
    await setHidden(page, false);
    await expect(decisionPanel(page)).toHaveCount(0, { timeout: 15_000 });
    await expect.poll(onLockScreen).toMatch(/of the \d/);
  });

  test("a replay holds the timer", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page);
    await pressDecision(page, "Send up pinch hitter");
    await expect(decisionPanel(page)).toHaveCount(0);
    await playToDecision(page);
    await page.keyboard.press("r");
    await expectTimerHeld(page);
    await page.keyboard.press("r");
    await expect(decisionPanel(page)).toContainText("auto-skip");
  });

  test("a dialog over the game holds the timer", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, SHIFT);
    await expect(decisionPanel(page)).toBeVisible();
    await page.getByTestId("saves-button").click();
    await expect(page.getByTestId("saves-modal")).toBeVisible();
    await expectTimerHeld(page);
  });

  test("the keyboard pauses, and reaches the answers first", async ({ page }) => {
    await openIn(page, "broadcast");
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    await page.keyboard.press("k");
    await expect(decisionPanel(page)).toContainText("timer paused");
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: "Yes, steal!" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(decisionPanel(page)).toHaveCount(0);
    await page.keyboard.press("k");
    expect((await playOn(page, 1)).lines[0]).toMatch(/steal/i);
  });

  test("an alert sent while away can answer the decision", async ({ page }) => {
    await openIn(page, "broadcast");
    await page.addInitScript(() => {
      const sent: unknown[] = [];
      Object.assign(window, { sentAlerts: sent });
      // Headless Chromium answers "denied" whatever the test grants.
      Object.defineProperty(Notification, "permission", { get: () => "granted" });
      ServiceWorkerRegistration.prototype.showNotification = (_title, options) => {
        sent.push({ data: options?.data, body: options?.body });
        return Promise.resolve();
      };
    });
    await loadScenario(page, STEAL);
    await expect(decisionPanel(page)).toBeVisible();
    await setHidden(page, true);
    type Alert = {
      body: string;
      data: { decision: unknown; pitchKey: number; gameInstanceId?: string };
    };
    const alerts = () =>
      page.evaluate(() => (window as unknown as { sentAlerts: Alert[] }).sentAlerts);
    await expect.poll(async () => (await alerts()).length).toBeGreaterThan(0);
    const [{ body, data }] = await alerts();
    expect(body).toMatch(/Steal from 1st base\? \(\d+% success\)/);
    const tap = (pitchKey: number) =>
      page.evaluate(
        ([alert, key]) =>
          navigator.serviceWorker.dispatchEvent(
            new MessageEvent("message", {
              data: {
                type: "NOTIFICATION_ACTION",
                action: "steal",
                payload: alert.decision,
                gameInstanceId: alert.gameInstanceId,
                pitchKey: key,
              },
            }),
          ),
        [data, pitchKey] as const,
      );
    // An alert left over from an earlier pitch must not answer this one.
    await tap(data.pitchKey - 1);
    await page.waitForTimeout(500);
    await expect(decisionPanel(page)).toBeVisible();
    await tap(data.pitchKey);
    await expect(decisionPanel(page)).toHaveCount(0);
    await setHidden(page, false);
    expect((await playOn(page, 1)).lines[0]).toMatch(/steal/i);
  });
});
