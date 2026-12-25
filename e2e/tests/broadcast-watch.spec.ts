import { expect, type Page, test } from "@playwright/test";

import {
  enter3D,
  introButton,
  loadDecision,
  skipIntroductions,
  SOFTWARE_3D,
  stage,
  startGameIn3D,
} from "../utils/helpers";
import { installVoices } from "../utils/helpers.voices";

/** Ways to follow a game: television, a seat in the stands, and radio without a picture. */
test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const press = (page: Page, name: string) =>
  // Drawing in software keeps the page too busy for a real pointer to wake hidden controls.
  page.getByRole("button", { name, exact: true }).dispatchEvent("click");

/** Everything that only a picture needs. */
const FOR_THE_PICTURE = /assets\/broadcast\/stadium|broadcast\/(ballpark|characters)\//;

test.describe("Radio", { tag: "@desktop-only" }, () => {
  test("downloads and draws no 3D, and takes manager decisions", async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => requests.push(request.url()));
    await page.addInitScript(() => {
      const original = HTMLCanvasElement.prototype.getContext;
      Object.assign(window, { drawing: 0 });
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args) {
        // The check whether 3D could run here asks for a context and gives it straight back.
        if (String(args[0]).startsWith("webgl") && this.isConnected)
          (window as unknown as { drawing: number }).drawing++;
        return original.apply(this, args as Parameters<typeof original>);
      } as typeof original;
    });
    await enter3D(page, { watching: "radio", commentary: "radio" });
    await loadDecision(page);
    await expect(page.getByTestId("radio-screen")).toBeVisible();
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 30_000 });
    await decision.getByRole("button").last().click();
    await expect(decision).toHaveCount(0);
    expect(requests.filter((url) => FOR_THE_PICTURE.test(url))).toEqual([]);
    expect(await page.evaluate(() => (window as unknown as { drawing: number }).drawing)).toBe(0);
  });

  test("keeps the game when the picture is turned on and off", async ({ page }) => {
    await enter3D(page, { watching: "radio" });
    await startGameIn3D(page);
    await press(page, "More");
    const from = page.getByRole("combobox", { name: "Watch from" });
    const picture: string[] = [];
    page.on(
      "request",
      (request) => FOR_THE_PICTURE.test(request.url()) && picture.push(request.url()),
    );
    await from.selectOption("tv");
    await expect(stage(page).locator("canvas:not([hidden])")).toBeVisible({ timeout: 120_000 });
    await expect(stage(page)).toHaveAttribute("data-ready", "true", { timeout: 120_000 });
    // Television does ask for what the test above looks for and must not find.
    expect(picture.length).toBeGreaterThan(3);
    await press(page, "More");
    await from.selectOption("radio");
    await expect(page.getByTestId("radio-screen")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();
  });
});

for (const { watching, goesOn } of [
  { watching: "radio", goesOn: true },
  { watching: "seat", goesOn: false },
])
  test(
    `${goesOn ? "goes on" : "waits"} while another app is in front (${watching})`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      await page.addInitScript(() => {
        const RealAudio = window.Audio;
        window.Audio = class extends RealAudio {
          constructor(source?: string) {
            super(source);
            Object.assign(window, { lastRecording: this });
          }
        };
      });
      // The park alone, because this machine has only the device's voices, which may not go on.
      await enter3D(page, { watching, pacing: "fast", muted: { booth: true } });
      await startGameIn3D(page);
      const situation = () => page.getByTestId("broadcast-scorebug").textContent();
      await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await page.waitForTimeout(3000);
      const left = await situation();
      // A phone lets the sound go on only while a recording of some length is playing.
      const recording = () =>
        page.evaluate(() => {
          const { lastRecording: audio } = window as { lastRecording?: HTMLAudioElement };
          return audio ? { paused: audio.paused, long: audio.duration > 5 } : null;
        });
      expect(await recording()).toEqual(goesOn ? { paused: false, long: true } : null);
      const onLockScreen = () =>
        page.evaluate(() => [
          navigator.mediaSession.playbackState,
          navigator.mediaSession.metadata?.title ?? "",
        ]);
      expect(await onLockScreen()).toEqual(
        goesOn ? ["playing", expect.stringMatching(/ \d+, .+ \d+$/)] : ["none", ""],
      );
      if (goesOn) await expect.poll(situation, { timeout: 60_000 }).not.toBe(left);
      else {
        await page.waitForTimeout(15_000);
        expect(await situation()).toBe(left);
      }
    },
  );

for (const watching of ["tv", "radio"])
  test(
    `one tap skips the introductions and not the first pitch (${watching})`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      await enter3D(page, { watching, muted: { booth: true } });
      await startGameIn3D(page);
      await expect(introButton(page)).toBeInViewport({ ratio: 1 });
      await skipIntroductions(page);
      const pitch = page.getByRole("button", { name: "Skip to the end of this play" });
      const count = () => page.getByTestId("broadcast-scorebug").textContent();
      const before = await count();
      // The pitcher works up to it as on any other pitch, and nothing is given away meanwhile.
      await expect(pitch).toBeEnabled({ timeout: 30_000 });
      await page.waitForTimeout(2000);
      expect(await count()).toBe(before);
      await expect.poll(count, { timeout: 60_000 }).not.toBe(before);
      await expect(introButton(page)).toHaveCount(0);
    },
  );

test(
  "a substitution during the introductions is in the lineup at once",
  { tag: "@desktop-only" },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("managerMode", "true"));
    await enter3D(page, { muted: { booth: true } });
    await startGameIn3D(page, { managedTeam: "0", teamsFixture: "full-squad-teams.json" });
    await press(page, "Manager");
    await press(page, "Substitution");
    const bench = page.getByLabel("Bench player to bring in");
    await bench.selectOption({ index: 1 });
    const change = page.getByRole("button", { name: "Sub In" });
    await expect(change).toBeEnabled();
    await change.dispatchEvent("click");
    await expect(change).toHaveCount(0);
    // The introductions go on, and nobody acts the change out before them.
    await expect(introButton(page)).toBeAttached();
    await expect(page.getByTestId("broadcast-graphic")).toBeVisible();
  },
);

test(
  "a continued game goes on behind another app before anybody has spoken (radio)",
  { tag: "@desktop-only" },
  async ({ page }) => {
    await installVoices(page, undefined, { recordings: true });
    await enter3D(page, { watching: "radio", commentary: "radio", pacing: "realistic" });
    // With a decision waiting nobody says a word, and the player has to be there all the same.
    await loadDecision(page);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Longer than the page waits before it calls the viewer gone.
    await page.waitForTimeout(3000);
    const player = () =>
      page.evaluate(() => [
        navigator.mediaSession.playbackState,
        navigator.mediaSession.metadata?.artist,
      ]);
    await expect.poll(player).toEqual(["playing", expect.stringContaining("Your call")]);
  },
);

/** Names of the buttons over the picture that are cut off or too small to touch. */
const badButtons = (page: Page) =>
  page.getByTestId("broadcast-stage").evaluate((frame) => {
    const edge = frame.getBoundingClientRect();
    return [...frame.querySelectorAll("button")]
      .filter((button) => button.checkVisibility({ visibilityProperty: true }))
      .filter((button) => {
        const box = button.getBoundingClientRect();
        const inside =
          box.left >= edge.left - 1 &&
          box.right <= edge.right + 1 &&
          box.top >= edge.top - 1 &&
          box.bottom <= edge.bottom + 1;
        return !inside || box.width < 40 || box.height < 40;
      })
      .map((button) => button.ariaLabel ?? button.textContent);
  });

const SMALL = [[320, 568], [360, 640], [390, 844], [568, 320], [740, 360]] as const; // prettier-ignore
for (const watching of ["seat", "eyes", "radio"] as const)
  test(
    `every control fits on small phones (${watching})`,
    { tag: "@desktop-only" },
    async ({ page }) => {
      await enter3D(page, { watching });
      await startGameIn3D(page);
      for (const [width, height] of SMALL) {
        await page.setViewportSize({ width, height });
        await expect.poll(() => badButtons(page), `${width} by ${height}`).toEqual([]);
        await expect(page.getByRole("button", { name: "Broadcast settings" })).toBeAttached();
      }
    },
  );

/** What the picture calls itself to a screen reader: only one view may own it. */
const picture = (page: Page) => stage(page).locator("canvas:not([hidden])");

test(
  "the eyes of a player or umpire can be picked, take decisions, and give way to a seat",
  { tag: "@desktop-only" },
  async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page, { watching: "eyes" });
    await loadDecision(page);
    const decision = page.getByTestId("manager-decision-panel");
    await expect(decision).toBeVisible({ timeout: 60_000 });
    await decision.getByRole("button").last().dispatchEvent("click");
    await expect(decision).toHaveCount(0);

    await press(page, "Change person");
    const picker = page.getByTestId("eyes-picker");
    await picker.getByRole("button", { name: "Plate umpire" }).dispatchEvent("click");
    const people = picker.getByRole("combobox", { name: "Player or umpire" });
    await expect(people).toHaveValue("ump_plate");
    await people.selectOption({ index: 14 });
    await expect(picker).toContainText("You stay with this player");
    await press(page, "Close whose eyes");
    await expect(picture(page)).toHaveAttribute("aria-label", /somebody's eyes/);

    await press(page, "More");
    await page.getByRole("combobox", { name: "Watch from" }).selectOption("seat");
    await expect(page.getByTestId("seat-picker")).toBeVisible();
    await expect(picture(page)).toHaveAttribute("aria-label", /^Your view of the ballpark/);
    await expect(picture(page)).toHaveCSS("touch-action", "none");
  },
);

test(
  "the view through somebody's eyes says why it does not turn, and leads to a seat",
  { tag: "@desktop-only" },
  async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await enter3D(page, { watching: "eyes" });
    await startGameIn3D(page);
    const why = page.getByTestId("eyes-locked");
    await expect(why).toBeEmpty();
    const finger = { pointerId: 1, isPrimary: true, button: 0, clientY: 300 };
    await picture(page).dispatchEvent("pointerdown", { ...finger, clientX: 120 });
    await picture(page).dispatchEvent("pointermove", { ...finger, clientX: 240 });
    await picture(page).dispatchEvent("pointerup", { ...finger, clientX: 240 });
    await expect(why).toContainText("To look around, take a seat");
    // It stays as long as somebody is on its button.
    const seat = page.getByRole("button", { name: "Take a seat" });
    await seat.focus();
    await testInfo.attach("why the view does not turn", {
      body: await page.screenshot(),
      contentType: "image/png",
    });
    await seat.dispatchEvent("click");
    await expect(page.getByTestId("seat-picker")).toBeVisible();
    await expect(picture(page)).toHaveAttribute("aria-label", /^Your view of the ballpark/);
  },
);

const SCREENS = { phone: [390, 844], sideways: [844, 390], desktop: [1280, 800] } as const;
for (const [screen, [width, height]] of Object.entries(SCREENS))
  test.describe(`A seat on ${screen}`, { tag: "@desktop-only" }, () => {
    test.use({ viewport: { width, height } });

    test("can be picked and changed, with the scorebug still there", async ({ page }) => {
      await enter3D(page, { watching: "seat" });
      await startGameIn3D(page);
      await press(page, "Change seat");
      const picker = page.getByTestId("seat-picker");
      await expect(picker.getByRole("combobox", { name: "Section" })).toBeVisible();
      await picker.getByRole("button", { name: "Upper deck" }).dispatchEvent("click");
      await expect(picker.getByRole("button", { name: "Upper deck" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await press(page, "Close seat map");
      await press(page, "Big screen");
      await expect(page.getByRole("button", { name: "Big screen" })).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await expect(page.getByTestId("broadcast-scorebug")).toBeVisible();
    });
  });
