import { expect, test } from "@playwright/test";

import { openBroadcast, startPausedGame } from "./broadcast-test-helpers";

test.use({
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  serviceWorkers: "block",
});

test(
  "all stadium audio levels stay on screen when the viewing controls wrap",
  { tag: ["@chromium-only", "@webgl"] },
  async ({ page }) => {
    await startPausedGame(page);
    for (const mode of ["classic", "broadcast"]) {
      if (mode === "broadcast") await openBroadcast(page);
      const toggle = page
        .getByLabel("Game viewing mode", { exact: true })
        .getByText("Stadium audio", { exact: true });
      await toggle.click();
      for (const [width, height] of [
        [320, 568],
        [375, 667],
        [568, 320],
        [768, 1024],
        [1024, 768],
      ]) {
        await page.setViewportSize({ width, height });
        for (const name of [
          "Stadium music volume",
          "Crowd volume",
          "Stadium ambience volume",
          "Sound effects volume",
        ]) {
          const slider = page.getByRole("slider", { name });
          await slider.scrollIntoViewIfNeeded();
          await expect(slider).toBeInViewport({ ratio: 0.98 });
          // Check label reachability too. The input can fit even when its label is clipped.
          const box = await slider.locator("..").boundingBox();
          expect(box!.x).toBeGreaterThanOrEqual(0);
          expect(box!.x + box!.width).toBeLessThanOrEqual(width);
          await slider.click({ trial: true });
        }
        const music = page.getByRole("slider", { name: "Stadium music volume" });
        await music.press("Home");
        await music.press("ArrowRight");
        await expect(music).toHaveAttribute("aria-valuetext", "5%");
        const mute = page.getByRole("button", { name: "Mute stadium music", exact: true });
        await mute.scrollIntoViewIfNeeded();
        await expect(mute).toBeInViewport({ ratio: 0.98 });
        const button = await mute.boundingBox();
        expect(button!.height).toBeGreaterThanOrEqual(44);
        expect(button!.width).toBeGreaterThanOrEqual(44);
        await mute.click();
        await expect(music).toHaveAttribute("aria-valuetext", "5%, muted");
        await page.getByRole("button", { name: "Unmute stadium music" }).press("Enter");
        await expect(music).toHaveAttribute("aria-valuetext", "5%");
      }
      await toggle.click();
    }
  },
);
