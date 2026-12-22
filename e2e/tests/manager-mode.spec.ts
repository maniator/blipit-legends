import { expect, type Locator, test } from "@playwright/test";

import {
  type Decision,
  importDecision,
  loadFixture,
  resetAppState,
  startGameViaPlayBall,
  waitForLogLines,
} from "../utils/helpers";

test.describe("Manager Mode", () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test("Manager Mode toggle is visible after game starts", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "manager1" });
    const toggle = page.getByTestId("manager-mode-toggle");
    await expect(toggle).toBeVisible({ timeout: 10_000 });
  });

  test("enabling Manager Mode shows strategy selector", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "manager2" });
    const toggle = page.getByTestId("manager-mode-toggle");
    await expect(toggle).toBeVisible({ timeout: 10_000 });

    // Enable manager mode
    await toggle.check();
    await expect(toggle).toBeChecked();

    // The strategy in use, with what it does, and a list that says it for every other one.
    const strategy = page.getByTestId("strategy-button");
    await expect(strategy).toHaveText(/Balanced/, { timeout: 5_000 });
    await expect(strategy).toHaveAccessibleDescription(/\w+ \w+/);
    await strategy.click();
    const contact = page.getByRole("button", { name: "Contact", exact: true });
    await expect(contact).toHaveAccessibleDescription(/\w+ \w+/);
    await contact.click();
    await expect(strategy).toHaveText(/Contact/);
  });

  test("manager decision panel appears and action can be taken", async ({ page }) => {
    // Load a fixture that already has pendingDecision=defensive_shift and
    // managerMode=true — the panel is visible immediately, no autoplay wait needed.
    await loadFixture(page, "pending-decision.json");

    await expect(page.getByTestId("manager-decision-panel")).toBeVisible({ timeout: 10_000 });

    // Take the first available action button to resolve the decision.
    const actionButtons = page.getByTestId("manager-decision-panel").getByRole("button");
    await actionButtons.first().click();

    // Decision panel should close once the action is dispatched.
    await expect(page.getByTestId("manager-decision-panel")).not.toBeVisible({ timeout: 5_000 });
  });

  test("a waiting decision waits as long as the game is paused", async ({ page }) => {
    await page.clock.install();
    await loadFixture(page, "pending-decision.json");
    const panel = page.getByTestId("manager-decision-panel");
    await expect(panel).toContainText("auto-skip", { timeout: 10_000 });

    await page.getByTestId("pause-play-button").click();
    await expect(panel).toContainText("timer paused");
    const left = await panel.getByRole("progressbar").getAttribute("aria-valuenow");
    await page.clock.runFor(30_000);
    await expect(panel.getByRole("progressbar")).toHaveAttribute("aria-valuenow", left!);

    await page.getByTestId("pause-play-button").click();
    await expect(panel).toContainText("auto-skip");
    await page.clock.runFor(12_000);
    await expect(panel).not.toBeVisible();
  });

  const secondsLeft = (panel: Locator) =>
    panel.getByRole("progressbar").getAttribute("aria-valuenow");

  const COVERS: [name: string, opener: RegExp][] = [
    ["Decision Tuning", /Decision Tuning/],
    ["the help page", /How to play/],
  ];
  for (const [name, opener] of COVERS) {
    test(`a waiting decision is not skipped behind ${name} on a phone`, async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.clock.install();
      await loadFixture(page, "pending-decision.json");
      const panel = page.getByTestId("manager-decision-panel");
      await expect(panel).toContainText("auto-skip", { timeout: 10_000 });

      await page.getByRole("button", { name: opener }).first().click();
      await expect(panel).toContainText("timer paused");
      const left = await secondsLeft(panel);
      await page.clock.runFor(30_000);
      expect(await secondsLeft(panel)).toBe(left);

      await page.keyboard.press("Escape");
      await expect(panel).toContainText("auto-skip");
      expect(Number(await secondsLeft(panel))).toBeGreaterThanOrEqual(Number(left) - 1);
    });
  }

  test("Decision Tuning never hides a running clock when the phone is turned", async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.clock.install();
    await loadFixture(page, "pending-decision.json");
    const panel = page.getByTestId("manager-decision-panel");
    await expect(panel).toContainText("auto-skip", { timeout: 10_000 });

    // Sideways the decision stays in front of the open panel, and can be answered.
    await page.getByRole("button", { name: /Decision Tuning/ }).click();
    const skip = panel.getByRole("button", { name: "Skip" });
    await expect(skip).toBeInViewport({ ratio: 0.99 });
    await skip.click({ trial: true });

    // Upright the panel covers it.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(panel).toContainText("timer paused");
  });

  for (const [width, height] of [
    [1280, 650],
    [1000, 700],
  ]) {
    test(`a decision comes into view under an open panel at ${width}x${height}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await loadFixture(page, "pending-decision.json");
      const panel = page.getByTestId("manager-decision-panel");
      await expect(panel).toBeVisible({ timeout: 10_000 });
      await page.getByRole("button", { name: /Decision Tuning/ }).click();
      await page.getByRole("button", { name: /Substitution/ }).click();
      await panel.getByRole("button", { name: "Skip" }).click();
      await page.getByRole("main").evaluate((main) => {
        main.scrollTo(0, 0);
        window.scrollTo(0, 0);
      });
      // The game goes on by itself; the next question must be in plain sight.
      await expect(panel).toBeVisible({ timeout: 60_000 });
      await expect(panel).toBeInViewport({ ratio: 0.99 });
      await expect(panel).toContainText("auto-skip");
    });
  }

  test("closing Decision Tuning after turning the phone resumes the game", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await startGameViaPlayBall(page, { seed: "turned" });
    await page.getByRole("button", { name: /Decision Tuning/ }).click();
    const pause = page.getByTestId("pause-play-button");
    await expect(pause).toHaveAttribute("aria-label", "Resume game");
    await page.setViewportSize({ width: 844, height: 390 });
    await page.keyboard.press("Escape");
    await expect(pause).toHaveAttribute("aria-label", "Pause game");
  });

  test("the pinch hitter list can be read and stays inside its panel", async ({ page }) => {
    await loadFixture(
      page,
      "pending-decision-pinch-hitter-handedness.json",
      "pending-decision-pinch-hitter-teams.json",
    );
    const list = page.getByTestId("pinch-hitter-select");
    await expect(list).toBeVisible({ timeout: 10_000 });
    const seen = await list.evaluate((select) => {
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map((part) => {
          const c = Number(part) / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const { color, backgroundColor } = getComputedStyle(select);
      const [text, back] = [luminance(color), luminance(backgroundColor)];
      const panel = select.closest('[data-testid="manager-decision-panel"]')!;
      return {
        contrast: (Math.max(text, back) + 0.05) / (Math.min(text, back) + 0.05),
        spill:
          select.getBoundingClientRect().right -
          (panel.getBoundingClientRect().right - parseFloat(getComputedStyle(panel).paddingRight)),
      };
    });
    expect(seen.contrast).toBeGreaterThan(4.5);
    expect(seen.spill).toBeLessThanOrEqual(1);
  });

  /** Phones upright and sideways, some with the browser's bars showing. */
  const PHONES = [
    [320, 568],
    [360, 640],
    [375, 667],
    [390, 664],
    [568, 320],
    [667, 375],
    [780, 360],
    [812, 375],
    [844, 340],
    [852, 393],
  ] as const;

  /** The tallest panel there is: long names, and a tired batter. */
  const TIRED_BATTER = {
    kind: "pinch_hitter",
    teamIdx: 0,
    lineupIdx: 2,
    pitcherHandedness: "R",
    currentBatterMatchupDeltaPct: -4,
    currentBatterPlateAppearances: 4,
    currentBatterFatigueContactPenalty: 2,
    currentBatterFatiguePowerPenalty: 2,
    candidates: ["vis_ph1", "vis_ph2"].map((id, i) => ({
      id,
      name: `Maximiliano Featherstonehaugh-Villanueva ${i + 1}`,
      position: "LF",
      contactMod: 10,
      powerMod: 0,
      matchupDeltaPct: 6,
    })),
  };

  // The away team is at bat, and a walk is for the manager in the field to decide.
  const DECISIONS: [string, Decision, 0 | 1][] = [
    ["pinch hitter for a tired batter", TIRED_BATTER, 0],
    ["intentional walk or steal", { kind: "ibb_or_steal", base: 1, successPct: 81 }, 1],
  ];

  for (const [name, decision, managedTeam] of DECISIONS) {
    test(`everything is in reach on phones: ${name}`, async ({ page }, testInfo) => {
      // It sets its own sizes, so one Chromium and one WebKit project are enough.
      test.skip(!["desktop", "iphone-15"].includes(testInfo.project.name));
      await page.setViewportSize({ width: 390, height: 664 });
      await page.clock.install();
      await importDecision(page, decision, { managedTeam });
      const panel = page.getByTestId("manager-decision-panel");
      await expect(panel).toBeVisible({ timeout: 10_000 });
      // Stops the ten-second countdown, so that every size sees the same decision.
      // The clock runs on until it is told to stop, which takes a slow machine a while.
      await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));

      for (const [width, height] of PHONES) {
        await test.step(`${width}x${height}`, async () => {
          await page.setViewportSize({ width, height });
          const parts = [
            ...(await panel.locator("button, select").all()),
            panel.getByText(/auto-skip/),
          ];
          for (const part of parts) {
            await expect(part).toBeInViewport({ ratio: 0.99 });
            // A trial click fails when something else covers the control.
            await part.click({ trial: true, timeout: 3_000 });
          }
          // Trial clicks scroll even where a finger can't, so check that a finger can.
          await expect(page.getByRole("main")).toHaveCSS("overflow-y", "auto");
          const substitution = page.getByRole("button", { name: /Substitution/ });
          await substitution.click({ trial: true, timeout: 3_000 });
        });
      }
    });
  }

  test("a substitution can be made on a small phone while a decision waits", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    await page.clock.install();
    await importDecision(page, TIRED_BATTER);
    await expect(page.getByTestId("manager-decision-panel")).toBeVisible({ timeout: 10_000 });
    // The clock runs on until it is told to stop, which takes a slow machine a while.
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 1000));
    await page.getByRole("button", { name: /Substitution/ }).click();
    const controls = page.getByTestId("substitution-panel").locator("button, select");
    await expect(controls.first()).toBeVisible();
    for (const control of await controls.all()) {
      if (await control.isDisabled()) continue;
      await control.click({ trial: true, timeout: 3_000 });
    }
  });

  test("pinch hitter decision shows handedness matchup context", async ({ page }, testInfo) => {
    // Today's engine shows the numbers of the save, the new one works them out from the players.
    const onNewEngine = testInfo.project.name === "new-engine";
    const [current, lefty, righty] = onNewEngine ? ["-5%", "+8%", "-5%"] : ["-4%", "+6%", "-2%"];
    await loadFixture(
      page,
      "pending-decision-pinch-hitter-handedness.json",
      "pending-decision-pinch-hitter-teams.json",
    );

    const panel = page.getByTestId("manager-decision-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });

    await expect(panel.getByText(/send up a pinch hitter vs RHP/i)).toBeVisible();
    await expect(panel.getByText(`Current batter platoon edge: ${current}`)).toBeVisible();
    await expect(panel.getByText(`Selected hitter platoon edge: ${lefty}`)).toBeVisible();

    const pinchHitterSelect = page.getByTestId("pinch-hitter-select");
    // Option format: "Name (Pos) [C +N, P +N, PA N] [+N%]"
    // Assert per-option to avoid false positives from cross-option regex matching.
    const jLeeOption = pinchHitterSelect.locator("option").filter({ hasText: /^J\. Lee \(LF\)/ });
    const kPatelOption = pinchHitterSelect
      .locator("option")
      .filter({ hasText: /^K\. Patel \(DH\)/ });

    await expect(jLeeOption).toHaveCount(1);
    await expect(kPatelOption).toHaveCount(1);

    await expect(jLeeOption).toHaveText(`J. Lee (LF) [C +10, P +0, PA 0] [${lefty}]`);
    await expect(kPatelOption).toHaveText(`K. Patel (DH) [C +0, P +10, PA 0] [${righty}]`);
  });
});
