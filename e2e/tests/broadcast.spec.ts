import { expect, type Locator, type Page, test } from "@playwright/test";
import { readFileSync } from "fs";
import path from "path";

import {
  computeSaveSignature,
  importTeamsFixture,
  resetAppState,
  startGameViaPlayBall,
} from "../utils/helpers";

/**
 * 3D Broadcast in the real app. The picture is drawn in software here, so these tests check the
 * page around and over it, and Manager Mode, rather than pixels. One browser covers every
 * screen size by resizing, because loading the ballpark is by far the slowest step.
 */
test.use({
  launchOptions: {
    args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  },
});
test.describe.configure({ timeout: 240_000 });

const SCREENS = [
  ["small phone, upright", 320, 568],
  ["compact phone, upright", 360, 640],
  ["phone, upright", 390, 844],
  ["phone, upright, browser bars showing", 390, 640],
  ["phone, sideways", 844, 390],
  ["phone, sideways, browser bars showing", 915, 250],
  ["narrow phone, sideways, browser bars showing", 667, 240],
  ["small tablet, upright", 744, 1133],
  ["tablet, upright", 820, 1180],
  ["tablet, sideways", 1180, 820],
  ["large tablet, upright", 1024, 1366],
  ["laptop", 1280, 720],
  ["desktop", 1920, 1080],
] as const;

const TOUCH_TARGET = 44;

type Decision = { kind: string; [key: string]: unknown };

const enter3D = async (page: Page, settings: object = {}): Promise<void> => {
  await page.addInitScript((stored) => {
    localStorage.setItem("gameView", JSON.stringify("broadcast"));
    localStorage.setItem("alertVolume", "0");
    localStorage.setItem("broadcastSettings", JSON.stringify({ quality: "low", ...stored }));
  }, settings);
};

const stage = (page: Page): Locator => page.getByTestId("broadcast-stage");

const waitForPicture = async (page: Page): Promise<void> => {
  await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 120_000 });
};

/** Loads a save that is waiting on a manager decision, optionally a different one. */
const loadDecision = async (page: Page, decision?: Decision): Promise<void> => {
  const file = path.resolve(__dirname, "../fixtures/pending-decision-pinch-hitter.json");
  const save = JSON.parse(readFileSync(file, "utf8"));
  if (decision) save.header.stateSnapshot.state.pendingDecision = decision;
  await resetAppState(page);
  await importTeamsFixture(page, "pending-decision-pinch-hitter-teams.json");
  if (decision) save.sig = await computeSaveSignature(page, save.header, save.events);
  await page.getByTestId("home-load-saves-button").click();
  await page.getByTestId("import-save-file-input").setInputFiles({
    name: "save.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(save)),
  });
  await waitForPicture(page);
};

/** Everything a viewer must be able to press or read, checked against the visible stage. */
const layoutProblems = (page: Page, minTarget: number): Promise<string[]> =>
  page.evaluate((min) => {
    const problems: string[] = [];
    const frame = document.querySelector('[data-testid="broadcast-stage"]')!;
    const box = frame.getBoundingClientRect();
    const inside = (r: DOMRect) =>
      r.left >= box.left - 1 &&
      r.right <= box.right + 1 &&
      r.top >= Math.max(0, box.top) - 1 &&
      r.bottom <= Math.min(innerHeight, box.bottom) + 1;
    if (document.documentElement.scrollWidth > innerWidth) problems.push("page scrolls sideways");
    for (const element of frame.querySelectorAll<HTMLElement>("button, select")) {
      const style = getComputedStyle(element);
      const rect = element.getBoundingClientRect();
      if (!rect.width || style.visibility === "hidden") continue;
      const name = element.getAttribute("aria-label") ?? element.textContent ?? "?";
      if (!inside(rect)) problems.push(`"${name}" is cut off`);
      if (rect.width < min - 0.5 || rect.height < min - 0.5) problems.push(`"${name}" is small`);
      const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      if (hit !== element && !element.contains(hit)) problems.push(`"${name}" is covered`);
    }
    const bug = frame.querySelector('[data-testid="broadcast-scorebug"]');
    if (!bug || !inside(bug.getBoundingClientRect())) problems.push("scorebug is cut off");
    const timer = [...frame.querySelectorAll('[data-testid="manager-decision-panel"] span')].find(
      (span) => /auto-skip|timer paused/.test(span.textContent ?? ""),
    );
    if (timer && !inside(timer.getBoundingClientRect())) problems.push("timer is cut off");
    return problems;
  }, minTarget);

const expectGoodLayouts = async (page: Page): Promise<void> => {
  // Paused, a decision stays up for as long as the checks take.
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  for (const [name, width, height] of SCREENS) {
    await test.step(name, async () => {
      await page.setViewportSize({ width, height });
      await expect.poll(() => layoutProblems(page, TOUCH_TARGET)).toEqual([]);
      await expect(page.getByTestId("manager-decision-panel")).toBeInViewport({ ratio: 0.5 });
    });
  }
};

test.describe("3D Broadcast", { tag: "@desktop-only" }, () => {
  test("a pinch-hitter decision fits every screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await expectGoodLayouts(page);
  });

  test("a steal decision fits every screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page, { kind: "steal", base: 1, successPct: 74 });
    await expectGoodLayouts(page);
  });

  test("the picture uses the room each screen has", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    const share = async (width: number, height: number) => {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const box = (await stage(page).boundingBox())!;
      return { width: box.width / width, height: box.height / height };
    };
    const sideways = await share(844, 390);
    expect(sideways.width).toBeGreaterThan(0.99);
    expect(sideways.height).toBeGreaterThan(0.8);
    const withBars = await share(915, 250);
    expect(withBars.width).toBeGreaterThan(0.99);
    expect(withBars.height).toBeGreaterThan(0.85);
    expect((await share(390, 844)).width).toBeGreaterThan(0.99);
    expect((await share(820, 1180)).height).toBeGreaterThan(0.5);
    expect((await share(1024, 1366)).height).toBeGreaterThan(0.5);
  });

  test("the page scrolls to everything outside the picture", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    for (const [width, height] of [
      [915, 250],
      [667, 240],
      [360, 560],
      [1000, 560],
    ]) {
      await page.setViewportSize({ width, height });
      // A wheel over the picture itself, where most swipes start.
      const box = (await stage(page).boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.6);
      await page.mouse.wheel(0, 5000);
      await expect(
        page
          .getByTestId("log-panel")
          .getByText(/play-by-play/i)
          .first(),
      ).toBeInViewport();
      await page.mouse.wheel(0, -5000);
      await expect(page.getByRole("button", { name: "Broadcast settings" })).toBeInViewport({
        ratio: 1,
      });
      await page.getByTestId("back-to-home-button").scrollIntoViewIfNeeded();
      await expect(page.getByTestId("back-to-home-button")).toBeInViewport({ ratio: 1 });
      await page.mouse.wheel(0, -5000);
    }
  });

  test("a decision can be answered in full screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Full screen" }).click();
    await expect(page.getByRole("button", { name: "Exit full screen" })).toBeVisible();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const box = document
            .querySelector('[data-testid="broadcast-stage"]')!
            .getBoundingClientRect();
          return [box.x, box.y, box.width - innerWidth, box.height - innerHeight];
        }),
      )
      .toEqual([0, 0, 0, 0]);
    expect(await layoutProblems(page, TOUCH_TARGET)).toEqual([]);
    await page.getByRole("button", { name: "Send up pinch hitter" }).click();
    await expect(page.getByTestId("manager-decision-panel")).toHaveCount(0);
    // The change is shown like any other play, so it needs the game to be running.
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await expect(page.getByTestId("broadcast-scorebug")).toContainText("Lee", { timeout: 30_000 });
  });

  test("the clock on a decision stops while a dialog or scrolling hides it", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 640 });
    await enter3D(page);
    await loadDecision(page);
    const panel = page.getByTestId("manager-decision-panel");
    const stopped = panel.getByText("timer paused");
    await expect(panel.getByText(/auto-skip/)).toBeVisible({ timeout: 30_000 });

    await page.getByRole("button", { name: "How to play" }).click();
    await expect(stopped).toBeAttached();
    await page.setViewportSize({ width: 844, height: 390 });
    // Longer than a decision lasts when it can be seen.
    await page.waitForTimeout(12_000);
    await expect(panel).toBeAttached();
    await page.keyboard.press("Escape");

    // Held sideways, the page scrolls far enough to take the whole decision away.
    await page.mouse.move(200, 200);
    await page.mouse.wheel(0, 5000);
    await expect(stopped).toBeAttached();
    await page.waitForTimeout(12_000);
    await page.mouse.wheel(0, -5000);
    await expect(panel.getByText(/auto-skip/)).toBeInViewport();
  });

  test("the manager panel opens over a waiting decision on every screen", async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const open = page.getByRole("button", { name: "Manager", exact: true });
    for (const [name, width, height] of SCREENS) {
      await test.step(name, async () => {
        await page.setViewportSize({ width, height });
        await open.click();
        await expect(page.getByTestId("manager-mode-toggle")).toBeInViewport();
        // The smallest screens have to scroll the panel to reach this one.
        const substitution = page.getByRole("button", { name: "Substitution" });
        await substitution.evaluate((button) => button.scrollIntoView({ block: "nearest" }));
        await expect(substitution).toBeInViewport({ ratio: 1 });
        await page.getByRole("button", { name: "Close manager" }).click();
        await expect(decision).toBeInViewport({ ratio: 0.5 });
      });
    }
  });

  test("a decision behind the manager panel is not timed", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page);
    await loadDecision(page);
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    await expect(decision).toBeHidden();
    // Longer than a decision lasts when it can be seen.
    await page.waitForTimeout(12_000);
    await expect(decision).toBeAttached();
    await page.getByRole("button", { name: "Close manager" }).click();
    await expect(decision.getByText(/auto-skip/)).toBeVisible();
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    await page.getByTestId("manager-mode-toggle").uncheck();
    await expect(decision).toHaveCount(0);
  });

  test("a paused game takes several changes in a row", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page);
    await loadDecision(page);
    await expect(page.getByTestId("manager-decision-panel")).toBeVisible({ timeout: 30_000 });
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Manager", exact: true }).click();
    const panel = page.getByTestId("substitution-panel");
    const substitute = async (row: number): Promise<string> => {
      await page.getByRole("button", { name: "Substitution" }).click();
      await expect(panel.getByTestId("substitution-wait")).toHaveCount(0);
      await panel.getByLabel("Player to replace").selectOption({ index: row });
      const bench = panel.getByLabel("Bench player to bring in").locator("option:checked");
      const name = (await bench.textContent())!.replace(/ \(.*/, "");
      await panel.getByRole("button", { name: "Sub In" }).click();
      return name;
    };
    const leadoff = await substitute(0);
    await page.getByRole("button", { name: "Substitution" }).click();
    const order = panel.getByLabel("Player to replace").locator("option");
    await expect(order.first()).toContainText(leadoff);
    await panel.getByRole("button", { name: "Close substitution panel" }).click();

    // The third hitter is at the plate, so the scorebug shows this one at once.
    const batter = await substitute(2);
    await expect(page.getByTestId("bug-batter")).toHaveText(batter.split(" ").pop()!);
    await page.getByRole("button", { name: "Close manager" }).click();
    await expect(page.getByRole("button", { name: "Resume", exact: true })).toBeVisible();
  });

  for (const full of [false, true]) {
    test(`a pinch hitter chosen during a pitch bats next${full ? ", in full screen" : ""}`, async ({
      page,
    }) => {
      await enter3D(page);
      await loadDecision(page);
      if (full) await page.getByRole("button", { name: "Full screen" }).click();
      await page.getByRole("button", { name: "Manager", exact: true }).click();
      await page.getByRole("button", { name: "Skip", exact: true }).click();
      // The pitch is on its way, and its result is already decided.
      await page.getByRole("button", { name: "Substitution" }).click();
      const panel = page.getByTestId("substitution-panel");
      const send = panel.getByRole("button", { name: "Sub In" });
      await expect(panel.getByTestId("substitution-wait")).toBeVisible();
      await expect(send).toBeDisabled();
      await expect(send).toBeEnabled({ timeout: 90_000 });

      // The game stands still for as long as the manager needs.
      const batter = page.getByTestId("bug-batter");
      const before = (await batter.textContent())!;
      const balls = page.getByTestId("broadcast-scorebug").getByRole("status");
      const count = await balls.textContent();
      await page.waitForTimeout(6_000);
      await expect(batter).toHaveText(before);
      await expect(balls).toHaveText(count!);

      const replace = panel.getByLabel("Player to replace");
      const order = await replace.locator("option").allTextContents();
      await replace.selectOption({ index: order.findIndex((name) => name.includes(before)) });
      const bench = panel.getByLabel("Bench player to bring in").locator("option:checked");
      const hitter = (await bench.textContent())!.replace(/ \(.*/, "");
      await send.click();
      await expect(batter).toHaveText(hitter.split(" ").pop()!);

      // The change counts from the very next pitch: this trip to the plate is the new hitter's.
      const line = page.getByTestId("log-panel").getByRole("row", { name: hitter });
      await expect(line).toHaveText(/\d/, { timeout: 150_000 });
    });
  }

  test("the controls step aside and come back for touch and keyboard", async ({ page }) => {
    await enter3D(page);
    await startGameViaPlayBallIn3D(page);
    const controls = page.locator("[data-idle]");
    await expect(controls).toHaveAttribute("data-idle", "true", { timeout: 30_000 });
    await page.keyboard.press("Shift");
    await expect(controls).toHaveAttribute("data-idle", "false");
    await expect(controls).toHaveAttribute("data-idle", "true", { timeout: 30_000 });
    await stage(page).click({ position: { x: 200, y: 250 } });
    await expect(controls).toHaveAttribute("data-idle", "false");
  });

  test("the view can be chosen before the game and changed during it", async ({ page }) => {
    await startGameViaPlayBall(page);
    await page.getByRole("radio", { name: /3D/ }).check({ force: true });
    await waitForPicture(page);
    await expect(page.getByTestId("scoreboard")).toHaveCount(0);
    await page.getByRole("radio", { name: "Classic" }).check({ force: true });
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await page.getByTestId("back-to-home-button").click();
    await page.getByTestId("home-new-game-button").click();
    const setup = page.getByTestId("exhibition-setup-page");
    await setup.getByRole("radio", { name: /3D/ }).check({ force: true });
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("gameView")))
      .toBe('"broadcast"');
  });
});

/** The shared helper waits for Classic's scoreboard, which 3D replaces. */
async function startGameViaPlayBallIn3D(page: Page): Promise<void> {
  await resetAppState(page);
  await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
  await page.getByTestId("home-new-game-button").click();
  await expect(page.getByTestId("new-game-custom-home-team-select")).not.toHaveValue("", {
    timeout: 20_000,
  });
  await page.getByTestId("play-ball-button").click();
  await waitForPicture(page);
}
