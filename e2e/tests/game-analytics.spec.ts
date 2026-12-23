import { expect, test } from "@playwright/test";

import { resetAppState, startGameViaPlayBall } from "../utils/helpers";

type Sent = [name: string, params: Record<string, unknown>, page: string];

test(
  "a new game is reported once, without names",
  { tag: "@desktop-only" },
  async ({ page }, testInfo) => {
    const engine = testInfo.project.name === "new-engine" ? "new" : "classic";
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
      .toEqual([["game_started", { manager: "off", view: "classic", engine }, "/game"]]);
    await page.waitForTimeout(3000);
    expect(await started()).toHaveLength(1);
    const [played] = await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      const { sent } = window as unknown as { sent: Sent[] };
      return new Promise<Sent[]>((done) =>
        setTimeout(() => done(sent.filter(([name]) => name === "session_end")), 2500),
      );
    });
    expect(played).toEqual(["session_end", { seconds: expect.any(Number), final: true }, "/game"]);
    expect(played[1].seconds).toBeGreaterThan(1);
  },
);

test("the recording question is asked once and leaves the menu usable", async ({ page }) => {
  await page.addInitScript(() => {
    const answer = localStorage.getItem("standInAnswer") ?? undefined;
    const setAnswer = (given: string) => {
      reporter.answer = given;
      localStorage.setItem("standInAnswer", given);
    };
    const reporter = Object.assign(() => {}, { answer, setAnswer });
    Object.assign(window, { blipitReport: reporter });
  });
  await page.goto("/");
  const question = page.getByRole("region", { name: /May we record/ });
  await expect(question).toBeInViewport();
  await page.getByTestId("home-help-button").click({ trial: true });
  await question.getByRole("button", { name: "No thanks" }).click();
  await expect(question).toBeHidden();
  await page.reload();
  await expect(page.getByRole("button", { name: /Screen recording is off/ })).toBeVisible();
  await expect(question).toBeHidden();
});

test("the question leaves the whole menu within reach on small screens", async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { blipitReport: () => {} }));
  for (const [width, height] of [
    [360, 640],
    [640, 360],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("region", { name: /May we record/ })).toBeInViewport();
    await page.getByTestId("home-report-link").click({ trial: true });
  }
});
