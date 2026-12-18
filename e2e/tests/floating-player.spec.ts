import { expect, type Page, test } from "@playwright/test";

import { logEntries, MODE, startPausedGame } from "./broadcast-test-helpers";

test.use({ serviceWorkers: "block" });

type VideoProbe = Window & {
  captured?: {
    element: HTMLVideoElement;
    track: MediaStreamTrack;
    initial: {
      live: boolean;
      width: number;
      height: number;
      hasAudio: boolean;
      activated: boolean;
    };
  };
};

async function openInlinePlayer(page: Page) {
  await page.addInitScript(() => {
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined });
    Object.defineProperty(document, "pictureInPictureEnabled", { value: false });
  });
  await startPausedGame(page);
  await expect(page.getByTestId(MODE)).toHaveValue("classic");
  await page.getByTestId("broadcast-pip").click();
  const player = page.getByTestId("floating-player");
  await expect(player).toHaveAttribute("data-destination", "inline");
  await expect(player).toBeInViewport({ ratio: 1 });
  return player;
}

test("Classic mini player keeps one live game across screens and restores playback controls", async ({
  page,
}) => {
  const player = await openInlinePlayer(page);
  const action = (name: string) => player.getByRole("button", { name, exact: true });
  const picture = player.getByRole("img");
  const field = page.getByTestId("field-view");
  const originalField = await field.evaluateHandle((node) => node);
  const pitches = logEntries(page);
  const before = await pitches.count();
  await expect(picture).toHaveAccessibleName(
    /.+ \d+, .+ \d+, (TOP|BOT) \d+, \d balls?, \d strikes?, \d outs?, (bases empty|runners on)/,
  );
  const score = await picture.getAttribute("aria-label");
  await action("Mute broadcast").click();
  await action("Unmute broadcast").click();
  await action("Move player to top").click();
  await action("Move player to bottom").click();
  await page.getByTestId("back-to-home-button").click();
  await expect(page.getByTestId("home-screen")).toBeVisible();
  await expect(page.getByTestId("app-volume-bar")).toHaveCount(0);
  await expect(field).toHaveCount(1);
  await expect(field).toBeHidden();
  await expect(pitches).toHaveCount(before);

  // Sample the middle of the field, away from the score rail and bases.
  // A pitch moves through this strip even when the main game is offscreen.
  const sample = () =>
    picture.evaluate((node: HTMLCanvasElement) => {
      const strip = node.getContext("2d")!.getImageData(318, 306, 4, 105);
      return strip.data.join(",");
    });
  const idle = await sample();
  await action("Resume game").click();
  await expect.poll(sample, { intervals: [50, 100], timeout: 10_000 }).not.toBe(idle);
  await expect.poll(() => picture.getAttribute("aria-label")).not.toBe(score);
  await action("Pause game").click();
  await expect(page.getByTestId("pause-play-button")).toHaveAttribute("aria-label", "Resume game");
  await expect.poll(() => pitches.count()).toBeGreaterThan(before);
  const paused = await pitches.count();
  await action("Return to game").click();
  await expect(page.getByTestId("broadcast-pip")).toHaveAttribute("data-pip-mode", "off");
  await expect(player).toHaveCount(0);
  await expect(field).toBeVisible();
  expect(await originalField.evaluate((node) => node.isConnected)).toBe(true);
  await expect(pitches).toHaveCount(paused);
  await expect(page.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");
  await page.getByTestId("broadcast-pip").click();
  await action("Close player").click();
  await expect(player).toHaveCount(0);
  await expect(field).toHaveCount(1);
  await expect(pitches).toHaveCount(paused);
});

test("a rejected system window releases real Classic capture and offers local playback @chromium-only", async ({
  page,
}) => {
  // Only replace the OS request. Exercise the real captured track, first
  // decoded frame, transient activation and cleanup through Chromium.
  await page.addInitScript(() => {
    Object.defineProperty(window, "documentPictureInPicture", { value: undefined });
    Object.defineProperty(document, "pictureInPictureEnabled", { value: true });
    HTMLVideoElement.prototype.requestPictureInPicture = function () {
      const stream = this.srcObject as MediaStream;
      const [track] = stream.getVideoTracks();
      (window as VideoProbe).captured = {
        element: this,
        track,
        initial: {
          live: track.readyState === "live",
          width: this.videoWidth,
          height: this.videoHeight,
          hasAudio: stream.getAudioTracks().length > 0,
          activated: navigator.userActivation.isActive,
        },
      };
      return Promise.reject(new DOMException("PiP blocked", "NotAllowedError"));
    };
  });
  await startPausedGame(page);
  await page.getByTestId("broadcast-pip").click();
  const player = page.getByTestId("floating-player");
  await expect(player).toHaveAttribute("data-destination", "inline");
  const probe = await page.evaluate(() => {
    const capture = (window as VideoProbe).captured;
    return (
      capture && {
        ...capture.initial,
        stopped: capture.track.readyState === "ended",
        released: capture.element.srcObject === null,
      }
    );
  });
  expect(probe).toEqual({
    live: true,
    width: 640,
    height: 452,
    hasAudio: false,
    activated: true,
    stopped: true,
    released: true,
  });
  await expect(player.getByText("Mini player · In this tab only")).toBeVisible();
  await player.getByRole("button", { name: "Close player" }).click();
  await expect(player).toHaveCount(0);
  await expect(page.getByTestId("field-view")).toBeVisible();
});
