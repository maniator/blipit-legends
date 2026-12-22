import { expect, test } from "@playwright/test";

import { resetAppState, startGameViaPlayBall } from "../utils/helpers";

type Sent = [name: string, params: Record<string, unknown>, page: string];

test("a new game is reported once, without names", { tag: "@desktop-only" }, async ({ page }) => {
  // The live site tells PostHog; here a stand-in writes down what it would be sent.
  await page.addInitScript(() => {
    const sent: Sent[] = [];
    Object.assign(window, { sent, blipitReport: (...event: Sent) => void sent.push(event) });
  });
  const started = () =>
    page.evaluate(() =>
      (window as unknown as { sent: Sent[] }).sent.filter(([name]) => name.startsWith("game_")),
    );
  await resetAppState(page);
  await startGameViaPlayBall(page);
  await expect
    .poll(started)
    .toEqual([["game_started", { manager: "off", view: "classic" }, "/game"]]);
  await page.waitForTimeout(3000);
  expect(await started()).toHaveLength(1);
});
