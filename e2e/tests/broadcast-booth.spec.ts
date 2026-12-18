import { expect, test } from "@playwright/test";

import { openBroadcast, startPausedGame } from "./broadcast-test-helpers";

test.use({
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  serviceWorkers: "block",
});

test(
  "previews both studio voices and carries independent gains into Radio and 3D",
  { tag: ["@chromium-only", "@webgl"] },
  async ({ page }) => {
    // Observe the decoded pack on the real Web Audio path without replacing
    // the decoder, audio clock, source starts or playback completion.
    await page.addInitScript(() => {
      const offsets: number[] = [];
      Object.assign(window, { boothOffsets: offsets });
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.sampleRate === 24000 && this.buffer.duration > 60)
          offsets.push(args[1] ?? 0);
        return start.apply(this, args);
      };
    });
    const offsets = () =>
      page.evaluate(() => (window as Window & { boothOffsets?: number[] }).boothOffsets ?? []);
    await startPausedGame(page);
    await page.getByTestId("speed-slider").press("ArrowLeft");
    const panel = page.getByLabel("Game viewing mode", { exact: true });
    const toggle = panel.getByText("Stadium audio", { exact: true });
    const lead = panel.getByRole("button", { name: "Preview play-by-play" });
    const analyst = panel.getByRole("button", { name: "Preview color commentator" });
    const level = panel.getByLabel("Play-by-play volume");
    await toggle.click();
    await expect(lead).toBeDisabled();
    await page.getByRole("slider", { name: "Announcement volume" }).press("End");
    await panel.getByLabel("TV voices").selectOption("studio");
    await expect(panel.getByRole("status").filter({ hasText: /Studio calls ready/ })).toBeVisible();
    expect(await offsets()).toEqual([]);
    await lead.click();
    await expect.poll(offsets).toHaveLength(1);
    await expect(lead).toBeVisible();
    await level.press("Home");
    await expect(lead).toBeDisabled();
    await expect(analyst).toBeEnabled();
    await panel.getByTestId("commentary-style").selectOption("radio");
    await expect(panel.getByLabel("Radio voices")).toHaveValue("studio");
    await analyst.click();
    await expect.poll(offsets).toHaveLength(2);
    const [first, second] = await offsets();
    expect(second).not.toEqual(first);
    await panel.getByLabel("Color commentator volume").press("Escape");
    await expect(toggle).toBeFocused();
    await openBroadcast(page);
    await toggle.click();
    await expect(level).toHaveValue("0");
    await expect(panel.getByLabel("Color commentator volume")).toHaveValue("1");
    await expect(panel.getByTestId("commentary-style")).toHaveValue("radio");
    await expect(panel.getByLabel("Radio voices")).toHaveValue("studio");
    expect(await offsets()).toHaveLength(2);
  },
);
