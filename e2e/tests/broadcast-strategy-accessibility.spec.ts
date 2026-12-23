import { expect, type Page, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { loadScenario, openIn, openManager } from "../utils/broadcastManager";
import { SOFTWARE_3D } from "../utils/helpers";

/** The strategy picker for people who use a keyboard, a screen reader, zoom or large taps. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const AXE = readFileSync(createRequire(__filename).resolve("axe-core/axe.min.js"), "utf8");
const QUIET = { state: { pendingDecision: null, baseLayout: [0, 0, 0], outs: 0 } };
const NAMES = ["Balanced", "Aggressive", "Patient", "Contact", "Power"];

type Axe = {
  run: (
    where: string,
    options: object,
  ) => Promise<{ violations: { id: string; nodes: { html: string }[] }[] }>;
};

/** What the axe rules for WCAG 2.2 A and AA find wrong inside the picker. */
const wcagProblems = async (page: Page) => {
  await page.evaluate(AXE);
  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: Axe }).axe.run(
      '[data-testid="strategy-picker"]',
      { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    );
    return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(" ")}`);
  });
};

/** Whether the focused control is on top at its middle, and not under a sticky title. */
const focusInSight = (page: Page) =>
  page.evaluate(() => {
    const focused = document.activeElement!;
    const box = focused.getBoundingClientRect();
    const top = document.elementFromPoint(box.x + box.width / 2, box.y + 4);
    return focused.contains(top) && getComputedStyle(focused).outlineStyle !== "none";
  });

for (const view of ["classic", "broadcast"] as const) {
  for (const [screen, width, height] of [
    ["a phone", 360, 740],
    ["a phone at the smallest width", 320, 568],
    ["a laptop", 1280, 800],
    ["a laptop zoomed to 200%", 640, 400],
  ] as const) {
    test(`the strategy picker is accessible in ${view} on ${screen}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await openIn(page, view);
      await loadScenario(page, QUIET);
      if (view === "broadcast") await openManager(page);
      const picker = page.getByTestId("strategy-picker");
      const button = picker.getByTestId("strategy-button");
      await expect(button).toHaveAccessibleName(/^Strategy: Balanced/);
      await expect(button).toHaveAccessibleDescription(/a bit of everything/i);
      expect(await wcagProblems(page)).toEqual([]);

      await button.focus();
      await page.keyboard.press("Enter");
      await expect(button).toHaveAttribute("aria-expanded", "true");
      const group = picker.getByRole("group", { name: "Strategy" });
      await expect(group).toHaveAccessibleDescription(/next pitch/);
      if (width < 1024) {
        const sheet = page.getByRole("dialog", { name: "Strategy" });
        await expect(sheet.getByRole("heading", { name: "Strategy" })).toBeVisible();
        await sheet.evaluate((element) =>
          Promise.all(element.getAnimations().map(({ finished }) => finished)),
        );
      }
      await expect(group.getByRole("button", { name: /^Balanced/, pressed: true })).toBeFocused();
      expect(await wcagProblems(page)).toEqual([]);

      // Tab reads every choice in order, in sight and large enough, and changes nothing.
      for (const name of NAMES) {
        const choice = group.getByRole("button", { name: new RegExp(`^${name} \\w+ \\w+`) });
        await expect(choice).toBeFocused();
        expect((await choice.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await focusInSight(page), `${name} in sight`).toBe(true);
        if (name !== "Power") await page.keyboard.press("Tab");
      }
      for (const _ of NAMES.slice(1)) {
        await page.keyboard.press("Shift+Tab");
        expect(await focusInSight(page), "in sight going back").toBe(true);
      }
      await expect(button).toHaveAccessibleName(/^Strategy: Balanced/);

      await page.keyboard.press("Escape");
      await expect(group).toBeHidden();
      await expect(button).toBeFocused();
      expect(await focusInSight(page), "the button in sight").toBe(true);

      await page.keyboard.press("Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await expect(button).toBeFocused();
      await expect(button).toHaveAccessibleName(/^Strategy: Aggressive/);
    });
  }
}
