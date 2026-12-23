import { expect, type Page, test } from "@playwright/test";

import { startGameViaPlayBall, waitForLogLines } from "../utils/helpers";
import { installVoices, spokenLines } from "../utils/helpers.voices";

/** The recorded announcer in the Classic view, in place of the browser's own voice. */
const start = async (page: Page, { recordings = true } = {}) => {
  const asked: string[] = [];
  page.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (pathname.startsWith("/broadcast/booth/")) asked.push(pathname);
  });
  await installVoices(page, 60, { recordings });
  await startGameViaPlayBall(page, { seed: "classicvoice1" });
  return asked;
};
const turnOn = (page: Page) => page.getByRole("button", { name: "Unmute announcements" }).click();
const voices = async (page: Page) => (await spokenLines(page)).map(({ by }) => by);

test.describe("Classic announcer", { tag: "@desktop-only" }, () => {
  test("Walt's recordings call the game, and no other voice is heard", async ({ page }) => {
    const asked = await start(page);
    await waitForLogLines(page, 3);
    // The helpers start games with the announcer off, and then nothing is fetched for him.
    expect(asked).toEqual([]);
    await turnOn(page);
    await expect
      .poll(async () => (await voices(page)).length, { timeout: 40_000 })
      .toBeGreaterThan(5);
    await page.getByRole("button", { name: "Mute announcements" }).click();
    const said = await voices(page);
    expect(said.filter((by) => by !== "recorded")).toEqual([]);
    // Only what was needed came, one file at a time.
    expect(asked.length).toBeLessThan(said.length + 15);
    await waitForLogLines(page, 25);
    expect((await voices(page)).length).toBeLessThan(said.length + 2);
  });

  test("the browser's voice calls the whole game where there are no recordings", async ({
    page,
  }) => {
    await start(page, { recordings: false });
    await turnOn(page);
    await expect
      .poll(async () => (await voices(page)).length, { timeout: 40_000 })
      .toBeGreaterThan(5);
    expect((await voices(page)).filter((by) => by !== "device")).toEqual([]);
  });
});
