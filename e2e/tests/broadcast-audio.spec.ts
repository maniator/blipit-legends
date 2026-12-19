import { expect, test } from "@playwright/test";

import { startGameViaPlayBall } from "../utils/helpers";
import { openBroadcast, startPausedGame } from "./broadcast-test-helpers";

test.use({
  launchOptions: { args: ["--enable-unsafe-swiftshader"] },
  serviceWorkers: "block",
});

interface OrganMonitor extends Window {
  opening: { starts: number; peak: number; played: number; rendered: number; audible: number };
}

for (const mode of ["classic", "broadcast"]) {
  test(
    `the ${mode} organ plays a full opening with stadium recordings unavailable`,
    { tag: ["@desktop-only", "@chromium-only", "@webgl"] },
    async ({ page }) => {
      const requests: string[] = [];
      await page.route("**/broadcast/audio/**", (route) => {
        requests.push(route.request().url());
        return route.abort();
      });
      await page.addInitScript((view) => {
        localStorage.setItem("speed", "700");
        localStorage.setItem("broadcastSpeed", "6500");
        localStorage.setItem("fieldViewMode", JSON.stringify(view));
        localStorage.setItem("broadcastMusicLevel", "0.6");
        for (const key of ["broadcastCrowdLevel", "broadcastStadiumLevel", "broadcastEffects"])
          localStorage.setItem(key, "0");
        localStorage.setItem("alertVolume", "0");
        // Software WebGL can block main-thread timers for the whole
        // performance. Measure rendered samples on the audio thread.
        const monitor = { starts: 0, peak: 0, played: 0, rendered: 0, audible: 0 };
        (window as unknown as OrganMonitor).opening = monitor;
        const moduleText = `
          registerProcessor("organ-meter", class extends AudioWorkletProcessor {
            peak = 0;
            frames = 0;
            audible = 0;
            process([channels, output]) {
              // Registration precedes the opening. Stay alive until a
              // real input arrives, then retire after disconnection.
              if (!channels.length) return !this.frames;
              this.frames += channels[0].length;
              for (const channel of channels)
                for (const sample of channel) this.peak = Math.max(this.peak, Math.abs(sample));
              // Count only quanta with signal at the destination during the opening.
              if (output.some(channel => channel.some(sample => Math.abs(sample) > 0.0001)))
                this.audible += channels[0].length;
              if (this.frames % 4096 === 0) {
                this.port.postMessage({peak:this.peak, rendered:this.frames/sampleRate, audible:this.audible/sampleRate});
              }
              return true;
            }
          });
        `;
        const meters = new WeakMap<BaseAudioContext, Promise<AudioWorkletNode>>();
        window.AudioContext = class extends AudioContext {
          constructor(options?: AudioContextOptions) {
            super(options);
            const url = URL.createObjectURL(new Blob([moduleText], { type: "text/javascript" }));
            const meter = this.audioWorklet
              .addModule(url)
              .then(() => {
                const node = new AudioWorkletNode(this, "organ-meter", {
                  numberOfInputs: 2,
                  numberOfOutputs: 0,
                });
                node.port.onmessage = ({
                  data,
                }: MessageEvent<
                  Pick<OrganMonitor["opening"], "peak" | "rendered" | "audible">
                >) => {
                  monitor.peak = Math.max(monitor.peak, data.peak);
                  monitor.rendered = data.rendered;
                  monitor.audible = data.audible;
                };
                return node;
              })
              .finally(() => URL.revokeObjectURL(url));
            meters.set(this, meter);
          }
        };
        // Observe the live master after music volume, fades and ducking.
        // Retain its original connection to the speakers.
        const outputs = new WeakMap<BaseAudioContext, AudioNode>();
        AudioNode.prototype.connect = new Proxy(AudioNode.prototype.connect, {
          apply(connect, source: AudioNode, args) {
            const result = Reflect.apply(connect, source, args);
            if (args[0] === source.context.destination) outputs.set(source.context, source);
            return result;
          },
        });
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          start.apply(this, args);
          if (this.buffer?.sampleRate !== 22050 || this.buffer.duration < 5) return;
          monitor.starts++;
          const began = this.context.currentTime;
          // Tap the running organ without replacing the game's output.
          void meters.get(this.context)!.then((meter) => {
            outputs.get(this.context)?.connect(meter, 0, 1);
            this.connect(meter, 0, 0);
          });
          this.addEventListener(
            "ended",
            () => {
              monitor.played = this.context.currentTime - began;
            },
            { once: true },
          );
        };
      }, mode);
      await startGameViaPlayBall(page, { seed: "organ-opening" });
      if (mode === "broadcast")
        await expect(page.getByTestId("broadcast-viewport")).toHaveAttribute("data-ready", "true", {
          timeout: 30_000,
        });
      const read = () => page.evaluate(() => (window as unknown as OrganMonitor).opening);
      await expect.poll(async () => (await read()).peak, { timeout: 15_000 }).toBeGreaterThan(0.03);
      await expect
        .poll(
          async () => {
            const { played, rendered } = await read();
            return Math.min(played, rendered);
          },
          { timeout: 12_000 },
        )
        .toBeGreaterThan(5);
      expect((await read()).audible).toBeGreaterThan(4);
      expect((await read()).starts).toBe(1);
      expect(requests).toEqual([]);
    },
  );
}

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
