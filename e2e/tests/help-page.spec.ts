/**
 * Help at /help, its topic pages at /help/:topicId, and the same pages in the in-game dialog.
 *
 * The mobile tests also guard an old regression: body has overflow:hidden at ≤768 px, so the
 * page container must scroll by itself instead of squeezing its content into the screen.
 */

import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";

import { disableAnimations, resetAppState, startGameViaPlayBall } from "../utils/helpers";

const TOPIC_COUNT = 12;

async function openHelpFromHome(page: Page): Promise<void> {
  await resetAppState(page);
  await disableAnimations(page);
  await page.getByTestId("home-help-button").click();
  await expect(page.getByTestId("help-home")).toBeVisible({ timeout: 10_000 });
}

test.describe("Help pages", () => {
  test("every topic opens at its own address and fits the screen", async ({ page }) => {
    await openHelpFromHome(page);
    const cards = page.locator('[data-testid^="help-card-"]');
    await expect(cards).toHaveCount(TOPIC_COUNT);
    const paths = await cards.evaluateAll((links) => links.map((a) => a.getAttribute("href")!));

    for (const path of paths) {
      await page.locator(`[data-testid^="help-card-"][href="${path}"]`).click();
      await expect(page).toHaveURL(new RegExp(`${path}$`));
      await expect(page.getByRole("heading", { level: 1 })).toBeInViewport();
      const overflow = await page
        .getByTestId("help-page")
        .evaluate((el) => el.scrollWidth - el.clientWidth);
      expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
      await page.getByTestId("help-page-back-button").click();
      await expect(page.getByTestId("help-home")).toBeVisible();
    }
  });

  test("a link to a section opens on that section", async ({ page }) => {
    await page.goto("/help/saves#where");
    await expect(page.getByRole("heading", { name: "Where everything is stored" })).toBeInViewport({
      timeout: 15_000,
    });
  });

  test("search finds an answer, and Back returns to the results", async ({ page }) => {
    await openHelpFromHome(page);
    // Real key presses, the last ones mid-word: these used to be lost or put in the wrong place.
    const search = page.getByTestId("help-search");
    await search.pressSequentially("lost sve");
    await search.press("ArrowLeft");
    await search.press("ArrowLeft");
    await search.pressSequentially("a");
    await expect(search).toHaveValue("lost save");
    await page.getByTestId("help-result").first().click();
    await expect(page).toHaveURL(/\/help\/saves#limit$/);
    await expect(page.getByRole("heading", { name: "Where did my save go?" })).toBeInViewport();
    await page.goBack();
    await expect(page.getByTestId("help-search")).toHaveValue("lost save");
  });

  test("an unknown topic shows the topic list", async ({ page }) => {
    await page.goto("/help/no-such-page");
    await expect(page.getByRole("alert")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator('[data-testid^="help-card-"]')).toHaveCount(TOPIC_COUNT);
  });
});

test.describe("Help during a game", () => {
  test("the game waits while help is open and carries on after", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "helpwaits" });
    const pauseButton = page.getByTestId("pause-play-button");
    const modal = page.getByTestId("instructions-modal");

    await page.getByTestId("instructions-help-button").click();
    await modal.getByTestId("help-card-manager-mode").click();
    await expect(modal.getByTestId("help-topic-manager-mode")).toBeVisible();
    await expect(page).toHaveURL(/\/game$/);
    await expect(pauseButton).toHaveAttribute("aria-label", "Resume game");

    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(pauseButton).toHaveAttribute("aria-label", "Pause game");
  });
});

test.describe("Help page — mobile scrolling", { tag: "@mobile-only" }, () => {
  test("the page scrolls to its end and the body does not grow", async ({ page }) => {
    await page.goto("/help/manager-mode");
    const helpPage = page.getByTestId("help-page");
    await expect(helpPage).toBeVisible({ timeout: 15_000 });
    await helpPage.evaluate((el) => el.scrollTo(0, el.scrollHeight));
    await expect(page.getByRole("heading", { name: "Read next" })).toBeInViewport();

    const { bodyHeight, viewportHeight } = await page.evaluate(() => ({
      bodyHeight: document.body.scrollHeight,
      viewportHeight: window.innerHeight,
    }));
    // 2px tolerance for sub-pixel rounding.
    expect(bodyHeight).toBeLessThanOrEqual(viewportHeight + 2);
  });
});
