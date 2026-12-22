import { expect, test } from "@playwright/test";
import { gunzipSync } from "node:zlib";

const SERVER = "https://posthog.test";

/** Everything a recording holds, as text. PostHog packs it, and parts of it once more. */
const unpack = (body: Buffer): string => {
  const open = (_key: string, value: unknown): unknown =>
    typeof value === "string" && value.startsWith("\u001f\u008b")
      ? gunzipSync(Buffer.from(value, "latin1")).toString()
      : value;
  const text = body[0] === 0x1f ? gunzipSync(body).toString() : body.toString();
  // What is sent while the page closes comes as base64.
  const json = /^[[{]/.test(text) ? text : Buffer.from(text, "base64").toString();
  return JSON.stringify(JSON.parse(json, open));
};

test(
  "a recording shows the page but no name that was typed",
  { tag: "@desktop-only" },
  async ({ page }) => {
    let recorded = "";
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    await page.route(`${SERVER}/**`, async (route) => {
      const body = route.request().postDataBuffer();
      if (body && route.request().url().includes("/s/")) recorded += unpack(body);
      await route.fulfill({ headers: cors, json: { sessionRecording: { endpoint: "/s/" } } });
    });
    await page.addInitScript((server) => {
      // PostHog records no robots, which this browser says it is.
      Object.defineProperty(navigator, "webdriver", { get: () => false });
      Object.defineProperty(navigator, "userAgentData", { get: () => undefined });
      const agent = navigator.userAgent.replace("Headless", "");
      Object.defineProperty(navigator, "userAgent", { get: () => agent });
      const visit = "01a29f87-3900-7c18-a214-dc5db859a1be";
      const project = { token: "phc_test", server };
      const reporter = { answer: "yes", visitor: visit, visit, project, follow() {} };
      Object.assign(window, { blipitReport: Object.assign(() => {}, reporter) });
    }, SERVER);

    await page.goto("/");
    await page.getByTestId("home-manage-teams-button").click();
    await page.getByTestId("manage-teams-create-button").click();
    await page.getByRole("textbox", { name: /Team Name/ }).fill("Secretive");
    await expect(page.getByText("Secretive").first()).toBeVisible();
    await expect.poll(() => recorded, { timeout: 15_000 }).toContain('*********"');
    expect(recorded).toContain("New Exhibition Game");
    expect(recorded).not.toContain("Secretive");
  },
);

test.describe("on a first visit", () => {
  // Every other test starts as if the intro had been shown (playwright.config.ts).
  test.use({ storageState: { cookies: [], origins: [] } });

  test("the question waits underneath the studio's intro", async ({ page }) => {
    await page.addInitScript(() => {
      const answers: string[] = [];
      const report = Object.assign(() => {}, {
        answer: undefined as string | undefined,
        readAnswer() {},
        setAnswer(answer: string) {
          answers.push(answer);
          report.answer = answer;
        },
      });
      Object.assign(window, { blipitReport: report, answers });
    });
    await page.goto("/");
    const intro = page.getByTestId("studio-intro");
    const question = page.getByTestId("recording-question");
    await expect(intro).toBeVisible();
    await expect(question).toBeAttached();
    const no = question.getByRole("button", { name: "No thanks", includeHidden: true });
    const place = (await no.boundingBox())!;
    const middle = { x: place.x + place.width / 2, y: place.y + place.height / 2 };

    const onTop = await page.evaluate(({ x, y }) => {
      const hit = document.elementFromPoint(x, y);
      return hit?.closest("[data-testid]")?.getAttribute("data-testid");
    }, middle);
    expect(onTop).toBe("studio-intro");
    expect(await intro.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);

    // A tap where the question's button is only skips the intro.
    await page.mouse.click(middle.x, middle.y);
    await expect(intro).toBeHidden({ timeout: 2_000 });
    expect(await page.evaluate(() => (window as unknown as { answers: string[] }).answers)).toEqual(
      [],
    );
    await expect(question).toBeInViewport();
    await no.click();
    await expect(question).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { answers: string[] }).answers)).toEqual(
      ["no"],
    );
  });
});
