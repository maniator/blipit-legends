import { expect, test } from "@playwright/test";

import { enter3D, loadDecision, SOFTWARE_3D } from "../utils/helpers";

test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

test(
  "help in 3D holds a waiting decision and explains it",
  { tag: "@desktop-only" },
  async ({ page }) => {
    await enter3D(page);
    await loadDecision(page);
    const panel = page.getByTestId("manager-decision-panel");
    // The picture is drawn in software here, so the page can take a while to show the decision.
    await expect(panel).toBeVisible({ timeout: 30_000 });

    await page.getByTestId("instructions-help-button").click();
    await expect(
      page
        .frameLocator('[data-testid="instructions-frame"]')
        .getByRole("heading", { name: "Pinch hitter?" }),
    ).toBeInViewport();
    await expect(panel.getByText("timer paused")).toBeAttached();

    await page.getByTestId("instructions-close-button").click();
    await expect(panel.getByText("timer paused")).toHaveCount(0);
    await expect(panel).toBeVisible();
  },
);
