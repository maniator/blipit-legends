/**
 * The help: a static site at /help/ (help-site/), also shown in a frame during a game.
 * Links between its pages are checked by `yarn build:help`.
 */

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { loadFixture, openHeaderSettings, startGameViaPlayBall } from "../utils/helpers";

const TOPIC_COUNT = 13;

const topicPaths = (page: Page): Promise<string[]> =>
  page
    .locator("main .topic-card a")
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

test("Report a bug goes straight to the report page", async ({ page }) => {
  await page.goto("/help/");
  await page.getByRole("link", { name: "Report a bug" }).click();
  await expect(page.getByTestId("contact-page-issue-link")).toBeVisible();
  await page.getByTestId("contact-page-back-button").click();
  await expect(page).toHaveURL(/\/help\/$/);
});

test("Credits are one tap from the help, and go back there", async ({ page }) => {
  await page.goto("/help/");
  await page.getByRole("link", { name: "Credits and licenses" }).click();
  await expect(page.getByRole("heading", { name: "Credits" })).toBeVisible();
  await page.getByRole("button", { name: "Go back to help" }).click();
  await expect(page).toHaveURL(/\/help\/$/);
});

test.describe("The main theme in the help", { tag: "@desktop-only" }, () => {
  /** Where in the recording each page started it. */
  type Heard = { page: string; from: number };
  const readHeard = (page: Page): Promise<Heard[]> =>
    page.evaluate(() => JSON.parse(sessionStorage.getItem("heard") ?? "[]"));

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (when, from = 0) {
        const heard = JSON.parse(sessionStorage.getItem("heard") ?? "[]");
        heard.push({ page: location.pathname, from });
        sessionStorage.setItem("heard", JSON.stringify(heard));
        start.call(this, when, from);
      };
    });
  });

  test("carries on through the help and back, and can be muted there", async ({ page }) => {
    await page.goto("/");
    await page.getByTestId("home-screen").click({ position: { x: 5, y: 5 } });
    await expect.poll(() => readHeard(page)).toEqual([{ page: "/", from: 0 }]);
    // Long enough to tell carrying on from starting over.
    await page.waitForTimeout(2_000);

    await page.getByTestId("home-help-button").click();
    await expect.poll(async () => (await readHeard(page)).length).toBe(2);
    await page.waitForTimeout(1_000);
    await page.getByRole("main").getByRole("link", { name: "Manager Mode" }).click();
    await expect.poll(async () => (await readHeard(page)).length).toBe(3);
    await page.waitForTimeout(1_000);
    await page.getByRole("link", { name: "← Home" }).click();
    await expect.poll(async () => (await readHeard(page)).length).toBe(4);

    const heard = await readHeard(page);
    expect(heard.map((start) => start.page)).toEqual(["/", "/help/", "/help/manager-mode/", "/"]);
    for (const [index, start] of heard.slice(1).entries()) {
      expect(start.from).toBeGreaterThan(heard[index].from + 0.5);
    }

    // Muting anywhere mutes everywhere, and unmuting goes back to the player's own level.
    await page.evaluate(() => localStorage.setItem("alertVolume", "0.3"));
    await page.getByTestId("home-help-button").click();
    // The app has a button of that name too.
    await expect(page).toHaveURL(/\/help\/$/);
    await page.getByRole("button", { name: "Mute music" }).click();
    await page.getByRole("main").getByRole("link", { name: "Manager Mode" }).click();
    await page.getByRole("button", { name: "Unmute music" }).click();
    await expect(page.getByRole("button", { name: "Mute music" })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem("alertVolume"))).toBe("0.3");
    const otherTab = await page.context().newPage();
    await otherTab.goto("/help/");
    await otherTab.evaluate(() => localStorage.setItem("alertVolume", "0"));
    await otherTab.close();
    await expect(page.getByRole("button", { name: "Unmute music" })).toBeVisible();
    await page.getByRole("link", { name: "← Home" }).click();
    const panel = await openHeaderSettings(page);
    await expect(panel.getByLabel("Music volume")).toHaveValue("0");
  });

  test("someone who comes straight to the help hears nothing", async ({ page }) => {
    await page.goto("/help/");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(page.getByRole("button", { name: "Mute music" })).toBeHidden();
    expect(await readHeard(page)).toEqual([]);
  });
});

test.describe("Help during a game", () => {
  test("a link into the app opens beside the game, which stays as it was", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "helpbug" });
    await page.getByTestId("instructions-help-button").click();
    const opened = page.waitForEvent("popup");
    await page
      .frameLocator('[data-testid="instructions-frame"]')
      .getByRole("link", { name: "Report a bug" })
      .click();
    const report = await opened;
    await expect(report.getByTestId("contact-page-issue-link")).toBeVisible();
    const closed = report.waitForEvent("close");
    // The page can be gone before the click reports back, which is an error of its own.
    await report
      .getByTestId("contact-page-back-button")
      .click()
      .catch(() => {});
    await closed;

    await expect(page).toHaveURL(/\/game$/);
    await page.getByTestId("instructions-close-button").click();
    await expect(page.getByTestId("pause-play-button")).toHaveAttribute("aria-label", "Pause game");
  });

  test("no link leads to a second game, which would change this one's settings", async ({
    page,
  }) => {
    await startGameViaPlayBall(page, { seed: "helplinks" });
    await page.getByTestId("instructions-help-button").click();
    const main = page.frameLocator('[data-testid="instructions-frame"]').getByRole("main");
    await main.getByRole("link", { name: "Start here" }).click();
    await expect(main.getByText("Open New Exhibition Game")).toBeVisible();
    await expect(main.getByRole("link", { name: "New Exhibition Game" })).toBeHidden();
    await expect(main.getByRole("link", { name: "Load Saved Game" })).toBeHidden();
  });

  test("the game waits while help is open and carries on after", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "helpwaits" });
    const pauseButton = page.getByTestId("pause-play-button");
    const modal = page.getByTestId("instructions-modal");
    const help = page.frameLocator('[data-testid="instructions-frame"]');

    await page.getByTestId("instructions-help-button").click();
    await expect(pauseButton).toHaveAttribute("aria-label", "Resume game");
    // This would leave the game.
    await expect(help.getByRole("link", { name: "← Home" })).toBeHidden();
    // The theme belongs to the home screen.
    await expect(help.getByRole("button", { name: "Mute music" })).toBeHidden();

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

test("Resume Current Game is still there after reading the help", async ({ page }) => {
  await startGameViaPlayBall(page, { seed: "helpresume" });
  await page.getByTestId("back-to-home-button").click();
  await page.getByTestId("home-help-button").click();
  await page.getByRole("link", { name: "← Home" }).click();
  await page.getByTestId("home-resume-current-game-button").click();
  await expect(page.getByTestId("scoreboard")).toBeVisible();
});

test("a waiting decision holds its countdown and opens its own explanation", async ({ page }) => {
  await loadFixture(page, "pending-decision.json");
  const panel = page.getByTestId("manager-decision-panel");
  await expect(panel).toBeVisible({ timeout: 10_000 });
  await page.getByTestId("instructions-help-button").click();
  await expect(
    page
      .frameLocator('[data-testid="instructions-frame"]')
      .getByRole("heading", { name: "Deploy defensive shift?" }),
  ).toBeInViewport();
  // On narrow screens a bar names the section being read.
  const sectionBar = page
    .frameLocator('[data-testid="instructions-frame"]')
    .locator(".display-current");
  if (await sectionBar.isVisible()) await expect(sectionBar).toHaveText("Deploy defensive shift?");
  await expect(panel.getByText("timer paused")).toBeVisible();
  await page.getByTestId("instructions-close-button").click();
  await expect(panel.getByText("timer paused")).toBeHidden();
  await panel.getByRole("button", { name: "Normal Alignment" }).click();
  await expect(panel).toBeHidden();
});

test.describe("Help on a phone", { tag: "@mobile-only" }, () => {
  test("the page scrolls to its end, and long tables turn into blocks", async ({ page }) => {
    await page.goto("/help/manager-mode/");
    const question = page.getByRole("rowheader", { name: "Balanced" });
    const [cell, table] = await Promise.all([
      question.boundingBox(),
      page.getByRole("table").last().boundingBox(),
    ]);
    expect(cell!.width).toBeGreaterThan(table!.width * 0.9);

    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.getByRole("heading", { name: "Read next" })).toBeInViewport();
  });

  test("Escape closes the topic menu before the help itself", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "helpmenu" });
    await page.getByTestId("instructions-help-button").click();
    const help = page.frameLocator('[data-testid="instructions-frame"]');
    const topic = help
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Glossary" });
    await help.getByRole("button", { name: "Menu" }).click();
    await expect(topic).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(topic).toBeHidden();
    await expect(page.getByTestId("instructions-modal")).toBeVisible();
  });
});
