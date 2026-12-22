import { expect, type Page, test } from "@playwright/test";

import { enter3D, SOFTWARE_3D, stage, startGameIn3D } from "../utils/helpers.broadcast";
import { resetAppState } from "../utils/helpers.core";

/** The live site tells PostHog; here a stand-in writes down what it would be sent. */
type Sent = [name: string, params: Record<string, unknown>];
type Recorder = { sent: Sent[]; blipitReport: (...event: Sent) => void };

const recordEvents = (page: Page): Promise<void> =>
  page.addInitScript(() => {
    const recorder = window as unknown as Recorder;
    recorder.sent = [];
    recorder.blipitReport = (...event) => void recorder.sent.push(event);
  });
const sentEvents = (page: Page): Promise<Sent[]> =>
  page.evaluate(() => (window as unknown as Recorder).sent);
const names = async (page: Page): Promise<string[]> =>
  (await sentEvents(page)).map(([name]) => name);

test.use({ launchOptions: SOFTWARE_3D });

test.describe("3D Broadcast usage reports", { tag: "@desktop-only" }, () => {
  test("a visit is reported from opening to leaving, with codes only", async ({ page }) => {
    test.setTimeout(240_000);
    await recordEvents(page);
    await enter3D(page);
    await resetAppState(page);
    await startGameIn3D(page);
    await expect.poll(() => names(page)).toContain("broadcast_ready");

    await page.getByTestId("view-switcher").getByLabel("Classic").check({ force: true });
    await expect(stage(page)).toBeHidden();
    await expect.poll(() => names(page)).toContain("broadcast_closed");

    const events = await sentEvents(page);
    const visit = events.map(([name]) => name);
    expect(visit.indexOf("broadcast_opened")).toBeLessThan(visit.indexOf("broadcast_ready"));
    expect(visit.filter((name) => name === "broadcast_opened")).toHaveLength(1);
    const find = (wanted: string) => events.find(([name]) => name === wanted)?.[1];
    expect(find("broadcast_ready")).toMatchObject({ quality: "low", load: "first" });
    expect(find("game_view_chosen")).toEqual({ view: "classic", place: "game" });
    expect(find("broadcast_closed")).toMatchObject({ finished: "no" });
    expect(visit).not.toContain("broadcast_failed");
    for (const [name, params] of events) {
      if (name === "$pageview") continue; // Routes, checked in reportPages.test.ts.
      for (const value of Object.values(params))
        if (typeof value === "string") expect(value).toMatch(/^[a-z0-9_]+$/);
    }
  });
});
