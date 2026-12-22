/**
 * The help: a static site at /help/ (help-site/), also shown in a frame during a game.
 * Links between its pages are checked by `yarn build:help`.
 */

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { startGameViaPlayBall } from "../utils/helpers";

const TOPIC_COUNT = 12;

const topicPaths = (page: Page): Promise<string[]> =>
  page
    .locator("main .sl-link-card a")
    .evaluateAll((links) => links.map((a) => a.getAttribute("href")!));

test.describe("Help pages", () => {
  test("every topic has its own page, which fits the screen", async ({ page }) => {
    await page.goto("/help/");
    const paths = await topicPaths(page);
    expect(new Set(paths).size).toBe(TOPIC_COUNT);

    for (const path of paths) {
      const response = await page.goto(path);
      // The words are in the HTML itself, not drawn by a script.
      expect(await response!.text(), path).toContain("Read next");
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
    }
  });

  test("an address without the final slash still reaches its section", async ({ page }) => {
    await page.goto("/help/saves#where-everything-is-stored");
    await expect(page).toHaveURL(/\/help\/saves\/#where-everything-is-stored$/);
    await expect(page.getByRole("heading", { name: "Where everything is stored" })).toBeInViewport({
      timeout: 15_000,
    });
  });

  test("search finds the answer", async ({ page }) => {
    await page.goto("/help/");
    await page.getByRole("button", { name: "Search" }).click();
    const search = page.getByRole("dialog", { name: "Search" });
    await search.getByRole("textbox").pressSequentially("lost save");
    await search.getByRole("link", { name: "Where did my save go?" }).click();
    await expect(page).toHaveURL(/\/help\/saves\/.*#where-did-my-save-go$/);
    await expect(page.getByRole("heading", { name: "Where did my save go?" })).toBeInViewport();
  });

  test("an unknown topic says so and leads to the topic list", async ({ page }) => {
    await page.goto("/help/no-such-page/");
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("link", { name: "See all help topics" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "How to Play" })).toBeVisible();
  });
});

test.describe("Help during a game", () => {
  test("the game waits while help is open and carries on after", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "helpwaits" });
    const pauseButton = page.getByTestId("pause-play-button");
    const modal = page.getByTestId("instructions-modal");
    const help = page.frameLocator('[data-testid="instructions-frame"]');

    await page.getByTestId("instructions-help-button").click();
    await expect(pauseButton).toHaveAttribute("aria-label", "Resume game");
    // This would leave the game.
    await expect(help.getByRole("link", { name: "← Home" })).toBeHidden();

    const historyLength = await page.evaluate(() => window.history.length);
    await help.getByRole("main").getByRole("link", { name: "Manager Mode" }).click();
    await expect(help.getByRole("heading", { level: 1 })).toHaveText("Manager Mode");
    await expect(page).toHaveURL(/\/game$/);
    expect(await page.evaluate(() => window.history.length)).toBe(historyLength);

    // Escape closes the search first, then the help.
    await help.getByRole("button", { name: "Search" }).click();
    await expect(help.getByRole("textbox")).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(help.getByRole("textbox")).toBeHidden();
    await expect(modal).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(pauseButton).toHaveAttribute("aria-label", "Pause game");
  });
});

test.describe("Help on a phone", { tag: "@mobile-only" }, () => {
  test("the page scrolls to its end, and long tables turn into blocks", async ({ page }) => {
    await page.goto("/help/manager-mode/");
    const question = page.getByRole("rowheader", { name: "Steal attempt?" });
    const [cell, table] = await Promise.all([
      question.boundingBox(),
      page.getByRole("table").first().boundingBox(),
    ]);
    expect(cell!.width).toBeGreaterThan(table!.width * 0.9);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole("heading", { name: "Read next" })).toBeInViewport();
  });
});
