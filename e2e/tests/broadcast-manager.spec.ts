import { expect, type Page, test } from "@playwright/test";

import {
  decisionPanel,
  loadScenario,
  openIn,
  openManager,
  openSubstitutions,
  pitchCount,
  playByPlay,
  playOn,
  press,
  pressDecision,
  scorebug,
  secondsLeft,
  skipPlay,
  skipPlayButton,
} from "../utils/broadcastManager";
import { SOFTWARE_3D } from "../utils/helpers";

/**
 * Manager Mode around a running 3D game: changes made while a play is on screen or a decision is
 * waiting, the auto-skip timer, and pausing. What each answer does to the game is compared with
 * Classic in broadcast-manager-decisions.spec.ts.
 */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const SCREENS = {
  phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true },
  "phone, sideways": { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true },
  tablet: { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
  desktop: { viewport: { width: 1280, height: 800 } },
};

const SHIFT = { managedTeam: 1, state: { pendingDecision: { kind: "defensive_shift" } } } as const;
const BUNT = { state: { outs: 0, pendingDecision: { kind: "bunt" } } };
/** Nobody on base and an early inning, so no decision interrupts. */
const QUIET = {
  state: {
    pendingDecision: null,
    inning: 3,
    inningRuns: [
      [0, 2],
      [3, 0],
    ],
    baseLayout: [0, 0, 0],
    baseRunnerIds: [null, null, null],
    outs: 0,
    defensiveShiftOffered: true,
  },
};

const pauseButton = (page: Page) => page.getByRole("button", { name: "Pause", exact: true });
const resumeButton = (page: Page) => page.getByRole("button", { name: "Resume", exact: true });
const waitNote = (page: Page) => page.getByTestId("substitution-wait");

/** Waits until a pitch is being acted out and its outcome is still ahead. */
const waitForPitch = async (page: Page): Promise<void> => {
  await expect(skipPlayButton(page)).toBeEnabled({ timeout: 30_000 });
};

const expectNoNewPitch = async (page: Page, seconds: number): Promise<void> => {
  const before = await pitchCount(page);
  const lines = await playByPlay(page);
  await page.waitForTimeout(seconds * 1000);
  expect(await pitchCount(page)).toBe(before);
  expect(await playByPlay(page)).toEqual(lines);
};

for (const [screen, use] of Object.entries(SCREENS)) {
  test.describe(`3D Manager Mode on a ${screen}`, { tag: "@desktop-only" }, () => {
    test.use(use);

    test("the game waits for a decision, then goes on", async ({ page }) => {
      await openIn(page, "broadcast");
      await loadScenario(page, BUNT);
      await expect(decisionPanel(page)).toContainText("Sacrifice bunt?");
      await expectNoNewPitch(page, 4);
      await pressDecision(page, "Yes, bunt!");
      await expect(decisionPanel(page)).toHaveCount(0);
      const { lines } = await playOn(page, 3);
      expect(lines[0]).toMatch(/bunt/i);
    });

    test("an unanswered decision is passed after ten seconds", async ({ page }) => {
      await openIn(page, "broadcast");
      await loadScenario(page, SHIFT);
      await expect(decisionPanel(page)).toContainText("auto-skip");
      expect(await secondsLeft(page)).toBeGreaterThan(5);
      await expect(decisionPanel(page)).toHaveCount(0, { timeout: 15_000 });
      await waitForPitch(page);
      expect((await playByPlay(page)).join()).not.toContain("shift");
    });

    test("pausing stops the timer and the answer still counts", async ({ page }) => {
      await openIn(page, "broadcast");
      await loadScenario(page, SHIFT);
      await expect.poll(() => secondsLeft(page)).toBeLessThan(10);
      await press(page, pauseButton(page));
      await expect(decisionPanel(page)).toContainText("timer paused");
      const left = await secondsLeft(page);
      await page.waitForTimeout(3000);
      expect(await secondsLeft(page)).toBe(left);

      await press(page, resumeButton(page));
      await expect(decisionPanel(page)).toContainText("auto-skip");
      expect(await secondsLeft(page)).toBeLessThanOrEqual(left);
      await press(page, pauseButton(page));
      await pressDecision(page, "Shift On (pop-outs ↑)");
      await expect(decisionPanel(page)).toHaveCount(0);
      await expect(resumeButton(page)).toBeVisible();
      await expectNoNewPitch(page, 2);

      await press(page, resumeButton(page));
      await expect.poll(() => pitchCount(page), { timeout: 30_000 }).toBeGreaterThan(0);
      expect((await playByPlay(page))[0]).toContain("Defensive shift deployed");
    });

    test("a substitution asked for during a pitch reaches the next one", async ({ page }) => {
      await openIn(page, "broadcast", "realistic");
      await loadScenario(page, QUIET);
      await waitForPitch(page);
      await expect(scorebug(page)).toContainText("C. Park batting");
      const panel = await openSubstitutions(page);
      const replace = panel.getByRole("button", { name: "Sub In" });
      const change = panel.getByRole("button", { name: "Change Pitcher" });
      await expect(waitNote(page)).toContainText("as soon as this play ends");
      await expect(replace).toBeDisabled();
      await expect(change).toBeDisabled();
      // The play ends by itself, and the game then stands still while the viewer chooses.
      await expect(waitNote(page)).toHaveCount(0, { timeout: 60_000 });
      await expectNoNewPitch(page, 3);
      const batter = /([A-Z]\. \w+) batting/.exec((await scorebug(page).textContent())!)![1];
      const line = panel.getByLabel("Player to replace");
      const slot = await line.locator("option", { hasText: batter }).getAttribute("value");
      await line.selectOption(slot);
      await panel.getByLabel("Bench player to bring in").selectOption({ label: "K. Patel (DH)" });
      const pitches = await pitchCount(page);
      await press(page, replace);
      await expect(panel).toHaveCount(0);
      await expect(scorebug(page)).toContainText("K. Patel batting", { timeout: 30_000 });
      await expect(async () => {
        await skipPlay(page);
        expect(await pitchCount(page)).toBeGreaterThan(pitches);
      }).toPass({ timeout: 60_000 });
      expect((await playByPlay(page)).join()).toContain(`K. Patel in for ${batter}`);
    });

    test("a substitution can be made while a decision waits", async ({ page }) => {
      test.fail(
        screen.startsWith("phone"),
        "Known bug: on phones the Manager panel stays hidden while a decision waits.",
      );
      await openIn(page, "broadcast");
      await loadScenario(page, SHIFT);
      await expect(decisionPanel(page)).toBeVisible();
      const panel = await openSubstitutions(page);
      await panel.getByLabel("Replacement pitcher").selectOption({ label: "S. Setup (RP)" });
      await press(page, panel.getByRole("button", { name: "Change Pitcher" }));
      await expect(scorebug(page)).toContainText("S. Setup pitching", { timeout: 30_000 });
      await expect(decisionPanel(page)).toBeVisible();
      await pressDecision(page, "Shift On (pop-outs ↑)");
      await expect(decisionPanel(page)).toHaveCount(0);
      const { lines } = await playOn(page, 2);
      expect(lines.join()).toContain("S. Setup now pitching");
      expect(lines.join()).toContain("Defensive shift deployed");
    });

    test("a pitching change shows the new pitcher", async ({ page }) => {
      await openIn(page, "broadcast");
      await loadScenario(page, { ...QUIET, managedTeam: 1 });
      await expect.poll(() => pitchCount(page), { timeout: 30_000 }).toBeGreaterThan(0);
      const panel = await openSubstitutions(page);
      await expect(waitNote(page)).toHaveCount(0, { timeout: 60_000 });
      await panel.getByLabel("Replacement pitcher").selectOption({ label: "S. Setup (RP)" });
      await press(page, panel.getByRole("button", { name: "Change Pitcher" }));
      await expect(scorebug(page)).toContainText("S. Setup pitching", { timeout: 30_000 });
      expect((await playByPlay(page)).join()).toContain("S. Setup now pitching");
    });
  });
}
