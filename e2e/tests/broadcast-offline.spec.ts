import { type BrowserContext, expect, type Locator, type Page } from "@playwright/test";
import path from "path";

import {
  enter3D,
  fastForward,
  importTeamsFixture,
  loadFixture,
  pauseGame,
  resetAppState,
  SOFTWARE_3D,
  waitForLogLines,
  waitForPicture as picture,
} from "../utils/helpers";
import { type Cable, test } from "../utils/helpers.network";
import {
  installVoices,
  serveStudioVoices,
  skipDrawing,
  spokenLines,
  STUDIO_FILES,
} from "../utils/helpers.voices";

/**
 * What 3D downloads, when, and whether it is enough. Offline here means that the browser has no
 * network at all, for the page and for the service worker.
 */
test.use({
  viewport: { width: 1000, height: 760 },
  video: "off",
  launchOptions: SOFTWARE_3D,
});
test.describe.configure({ timeout: 180_000 });

const SAVED = "3D is saved on this device and works offline.";

/** Anything only 3D needs. */
const FOR_3D = /^\/(assets\/)?broadcast\/|\.worker-/;
/** The list of what a download holds. */
const LIST = "/broadcast/offline.json";

/** Asked for in case there is something newer. Offline, the saved copy answers instead. */
const NEWER = [LIST, "/broadcast/voices/manifest.json"];

/** Every request for something only 3D needs, whoever makes it. */
const watch3DRequests = (context: BrowserContext): string[] => {
  const seen: string[] = [];
  context.on("request", (request) => {
    const { pathname } = new URL(request.url());
    if (FOR_3D.test(pathname)) seen.push(pathname);
  });
  return seen;
};

/** Requests for 3D that the saved copy could not answer. Listen once the old page is gone. */
const watchMissing = (page: Page): string[] => {
  const missing: string[] = [];
  const note = (url: string) => {
    const { pathname } = new URL(url);
    if (FOR_3D.test(pathname) && !NEWER.includes(pathname)) missing.push(pathname);
  };
  page.on("requestfailed", (request) => note(request.url()));
  page.on("response", (response) => response.status() >= 400 && note(response.url()));
  return missing;
};

/** How every opening of the broadcast greets the audience. */
const WELCOME =
  /welcome to the ballpark|it is time for baseball|glad you could join us|Walt Brannigan/i;

const prepare = async (page: Page, view?: "broadcast"): Promise<void> => {
  await skipDrawing(page);
  if (view) await enter3D(page, { pacing: "fast" });
  await page.addInitScript(() => localStorage.setItem("speed", "150"));
  await resetAppState(page);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
};

/** Imports the teams each time, because the fixture's are not listed after a reload. */
const startGame = async (page: Page): Promise<void> => {
  await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
  await page.getByTestId("home-new-game-button").click();
  await page.getByTestId("seed-input").fill("offline");
  await expect(page.getByTestId("new-game-custom-home-team-select")).not.toHaveValue("", {
    timeout: 20_000,
  });
  await page.getByTestId("play-ball-button").click();
};

/** A click, not a check: offline, the choice is back on Classic before a check could see it. */
const choose3D = (page: Page): Promise<void> =>
  page.getByRole("radio", { name: /3D/ }).click({ force: true });

const openSettings = async (page: Page): Promise<Locator> => {
  // The controls may fade out again before a slow machine gets to the click.
  await expect(async () => {
    await page.keyboard.press("Shift");
    await page.getByRole("button", { name: "Broadcast settings" }).click({ timeout: 2000 });
  }).toPass({ timeout: 30_000 });
  return page.getByTestId("broadcast-settings");
};

/** Cuts the connection. `setOffline` is what tells the page about it, as a real browser would. */
const goOffline = async (page: Page, context: BrowserContext, cable: Cable): Promise<void> => {
  await cable.unplug();
  await context.setOffline(true);
  const reachable = await page.evaluate(() =>
    Promise.all(
      // One the service worker passes on, and one it fetches itself.
      ["/robots.txt", "/broadcast/audio/not-a-sound.mp3"].map((url) =>
        fetch(url, { cache: "no-store" }).then(
          () => true,
          () => false,
        ),
      ),
    ),
  );
  expect(reachable, "the network should be gone").toEqual([false, false]);
};

const goOnline = async (context: BrowserContext, cable: Cable): Promise<void> => {
  await cable.plugIn();
  await context.setOffline(false);
};

test.describe("3D offline", { tag: "@desktop-only" }, () => {
  test("a visitor who stays in Classic downloads nothing for 3D", async ({ page, context }) => {
    const requests = watch3DRequests(context);
    await prepare(page);
    await startGame(page);
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    // The app looks for updates of a saved 3D fifteen seconds after it opens.
    await page.waitForTimeout(18_000);
    await waitForLogLines(page, 3);
    expect(requests).toEqual([]);
    const stores = await page.evaluate(() => caches.keys());
    expect(stores.filter((name) => name.includes("broadcast"))).toEqual([]);
    const kept = await page.evaluate(async () => {
      const stores = await Promise.all((await caches.keys()).map((name) => caches.open(name)));
      const files = await Promise.all(stores.map((store) => store.keys()));
      return files.flat().map(({ url }) => new URL(url).pathname);
    });
    expect(kept).toContain("/index.html");
    expect(kept.filter((file) => FOR_3D.test(file))).toEqual([]);
    // The same watcher does see 3D once it is asked for.
    await choose3D(page);
    await picture(page);
    expect(requests).not.toEqual([]);
  });

  test("after one visit, a game opens and plays in 3D offline", async ({
    page,
    context,
    cable,
  }) => {
    // Any route turns off the browser's own cache, which could hide a file that was not saved.
    await context.route("**/no-such-file", (route) => route.continue());
    await prepare(page, "broadcast");
    await startGame(page);
    await picture(page);
    const settings = await openSettings(page);
    await expect(settings).toContainText(SAVED, { timeout: 60_000 });

    await goOffline(page, context, cable);
    await page.goto("/");
    const missing = watchMissing(page);
    await startGame(page);
    await picture(page);
    await waitForLogLines(page, 4, 90_000);
    await expect(await openSettings(page)).toContainText(SAVED);
    expect(missing).toEqual([]);
  });

  test("a saved game opens in 3D offline", async ({ page, context, cable }) => {
    await prepare(page, "broadcast");
    await startGame(page);
    await picture(page);
    await expect(await openSettings(page)).toContainText(SAVED, { timeout: 60_000 });
    await goOffline(page, context, cable);
    await importTeamsFixture(page, "fixture-teams.json", { minTeams: 2 });
    const missing = watchMissing(page);
    await page.getByTestId("home-load-saves-button").click();
    await page
      .getByTestId("import-save-file-input")
      .setInputFiles(path.resolve(__dirname, "../fixtures/mid-game-with-rbi.json"));
    await picture(page);
    await expect(page.getByTestId("bug-inning")).toHaveText("5");
    await waitForLogLines(page, 3, 90_000);
    expect(missing).toEqual([]);
  });

  test("a download that is cut off can be finished later", async ({ page, context, cable }) => {
    let cut = true;
    await context.route("**/broadcast/audio/**", (route) =>
      cut ? route.abort("connectionreset") : route.continue(),
    );
    await prepare(page, "broadcast");
    await startGame(page);
    await picture(page);
    const settings = await openSettings(page);
    await expect(settings.getByRole("alert")).toContainText("3D could not be saved", {
      timeout: 60_000,
    });
    await expect(settings).not.toContainText(SAVED);
    cut = false;
    await settings.getByRole("button", { name: "Try again" }).click();
    await expect(settings).toContainText(SAVED, { timeout: 60_000 });
    await goOffline(page, context, cable);
    await page.goto("/");
    await startGame(page);
    await picture(page);
  });

  for (const [missing, prefix] of [
    ["3D itself", "/assets/broadcast/"],
    ["the players and ballpark", "/broadcast/"],
  ]) {
    test(`when ${missing} cannot be downloaded, the game plays in Classic and says why`, async ({
      page,
      context,
    }) => {
      let cut = true;
      await context.route(
        ({ pathname }) => pathname.startsWith(prefix) && pathname !== LIST,
        (route) => (cut ? route.abort("connectionreset") : route.continue()),
      );
      await prepare(page, "broadcast");
      await startGame(page);
      await expect(page.getByTestId("broadcast-unavailable")).toContainText(
        "3D Broadcast could not be downloaded",
        { timeout: 30_000 },
      );
      await expect(page.getByTestId("scoreboard")).toBeVisible();
      await waitForLogLines(page, 3);
      cut = false;
      await choose3D(page);
      await picture(page);
    });
  }

  test("downloaded studio voices speak offline too", async ({ page, context, cable }) => {
    const download = await serveStudioVoices(context);
    await installVoices(page);
    await prepare(page, "broadcast");
    await startGame(page);
    await picture(page);
    const settings = await openSettings(page);
    await settings.getByRole("button", { name: /^Download \(/ }).click();
    await expect(settings).toContainText("Studio voices are downloaded");
    await expect(settings).toContainText(SAVED, { timeout: 60_000 });
    download.disconnect();
    await goOffline(page, context, cable);
    await page.goto("/");
    await startGame(page);
    await picture(page);
    await expect
      .poll(async () => (await spokenLines(page)).filter(({ by }) => by === "studio").length, {
        timeout: 60_000,
      })
      .toBeGreaterThan(1);
    expect(download.requested).toEqual([...STUDIO_FILES]);
  });

  test("the recorded announcers do the talking, and still do offline", async ({
    page,
    context,
    cable,
  }) => {
    test.setTimeout(480_000);
    // They save themselves once twelve lines were heard, one small file at a time.
    await fastForward(page, 6);
    await installVoices(page, undefined, { recordings: true });
    await prepare(page, "broadcast");
    await startGame(page);
    await picture(page);
    const { clips, names } = await page.evaluate(() =>
      fetch("/broadcast/booth/manifest.json").then(
        (list) =>
          list.json() as Promise<{
            clips: Record<string, Record<string, string>>;
            names: string[];
          }>,
      ),
    );
    // Names, scores and the like are saved once they are said, on top of these.
    const files = new Set(Object.values(clips).flatMap((lines) => Object.values(lines)));
    names.forEach((name) => files.delete(name));
    expect(files.size).toBeGreaterThan(400);
    const saved = () =>
      page.evaluate(async () => {
        const store = await caches.open("ballgame-broadcast-booth");
        return (await store.keys()).map(({ url }) => url).filter((url) => url.endsWith(".mp3"));
      });
    const unsaved = async () => {
      const urls = await saved();
      return [...files].filter((file) => !urls.some((url) => url.endsWith(`${file}.mp3`)));
    };
    await expect.poll(unsaved, { timeout: 330_000, intervals: [2000] }).toEqual([]);
    expect(new Set((await spokenLines(page)).map(({ by }) => by))).toEqual(new Set(["recorded"]));

    await goOffline(page, context, cable);
    await page.goto("/");
    const missing = watchMissing(page);
    await startGame(page);
    await picture(page);
    const heard = async () => (await spokenLines(page)).map(({ by }) => by);
    await expect.poll(async () => (await heard()).length, { timeout: 60_000 }).toBeGreaterThan(5);
    expect(new Set(await heard())).toEqual(new Set(["recorded"]));
    expect(missing).toEqual([]);
  });

  /** 3D was never opened on this device, so there is nothing to open it from. */
  const expectClassicWithMessage = async (page: Page): Promise<void> => {
    await expect(page.getByTestId("scoreboard")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("broadcast-unavailable")).toContainText(
      "You're offline and 3D isn't saved",
    );
    // The player's choice is kept for when there is a connection again.
    expect(await page.evaluate(() => localStorage.getItem("gameView"))).toBe('"broadcast"');
    await waitForLogLines(page, 3);
  };

  test("opened offline for the first time, the game plays in Classic and says why", async ({
    page,
    context,
    cable,
  }) => {
    await prepare(page, "broadcast");
    await goOffline(page, context, cable);
    await startGame(page);
    await expectClassicWithMessage(page);
    await goOnline(context, cable);
    await choose3D(page);
    await picture(page);
  });

  test("choosing 3D offline for the first time during a game keeps the game", async ({
    page,
    context,
    cable,
  }) => {
    await prepare(page);
    await startGame(page);
    await expect(page.getByTestId("scoreboard")).toBeVisible();
    await waitForLogLines(page, 3);
    const log = page.getByTestId("play-by-play-log").locator("[data-log-index]");
    const firstLine = page.getByTestId("play-by-play-log").locator('[data-log-index="0"]');
    const opening = await firstLine.textContent();
    const lines = await log.count();
    await goOffline(page, context, cable);
    await choose3D(page);
    await expectClassicWithMessage(page);
    await waitForLogLines(page, lines + 3);
    await expect(firstLine).toHaveText(opening!);
    await goOnline(context, cable);
    await choose3D(page);
    await picture(page);
  });
});

test.describe("Saved games in 3D", { tag: "@desktop-only" }, () => {
  test("a saved game opens where it was left, and plays on", async ({ page }) => {
    await installVoices(page);
    await prepare(page);
    await page.addInitScript(() => localStorage.setItem("speed", "1200"));
    await loadFixture(page, "mid-game-with-rbi.json");
    await pauseGame(page);
    // Classic says where it stopped: a pitch may be thrown before the pause.
    const count = await page.getByRole("status", { name: /^Count:/ }).getAttribute("aria-label");
    const [balls, strikes, outs] = count!.match(/\d/g)!;
    const saidInClassic = (await spokenLines(page)).length;
    await choose3D(page);
    await picture(page);
    const bug = page.getByTestId("broadcast-scorebug");
    await expect(bug.getByTestId("bug-inning")).toHaveText("5");
    await expect(bug.getByTestId("bug-score-0")).toHaveText("3");
    await expect(bug.getByTestId("bug-score-1")).toHaveText("2");
    await expect(bug.getByTestId("bug-count")).toHaveText(`${balls}-${strikes}`);
    await expect(bug.getByTestId("bug-outs")).toHaveAttribute("data-outs", outs);
    // Joined in the fifth inning, nobody welcomes the audience to the ballpark.
    await page.getByRole("button", { name: "Resume", exact: true }).click();
    await expect
      .poll(async () => (await spokenLines(page)).length, { timeout: 60_000 })
      .toBeGreaterThan(saidInClassic + 2);
    const said = (await spokenLines(page)).slice(saidInClassic).map(({ text }) => text);
    expect(said.join(" ")).not.toMatch(WELCOME);
  });
});
