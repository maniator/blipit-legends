import type { BoothLine, VoiceEngine } from "@feat/broadcast/booth/types";
import { describe, expect, it, vi } from "vitest";

import { createSwitchingEngine } from "./switchingEngine";

const line = {} as BoothLine;
const never = () => new AbortController().signal;

const fake = (kind: VoiceEngine["kind"]) => {
  let finish = () => {};
  const engine: VoiceEngine = {
    kind,
    whenReady: vi.fn(async () => undefined),
    prepare: vi.fn(async () => undefined),
    speak: vi.fn(() => new Promise<boolean>((resolve) => (finish = () => resolve(true)))),
    setPaused: vi.fn(),
    setVolume: vi.fn(),
    dispose: vi.fn(),
  };
  return { engine, finish: () => finish() };
};

describe("switching voices during a game", () => {
  it("lets the old voice finish its line before letting it go", async () => {
    const device = fake("device");
    const studio = fake("neural");
    const booth = createSwitchingEngine(device.engine);
    booth.setPaused(true);
    const spoken = booth.speak(line, never());
    booth.switchTo(studio.engine);
    expect(booth.kind).toBe("neural");
    expect(studio.engine.setPaused).toHaveBeenCalledWith(true);
    expect(device.engine.dispose).not.toHaveBeenCalled();

    // Pausing still reaches the line being finished.
    booth.setPaused(false);
    expect(device.engine.setPaused).toHaveBeenLastCalledWith(false);
    device.finish();
    await expect(spoken).resolves.toBe(true);
    expect(device.engine.dispose).toHaveBeenCalledTimes(1);

    void booth.speak(line, never());
    expect(studio.engine.speak).toHaveBeenCalledTimes(1);
  });

  it("drops an idle voice at once, and everything on dispose", () => {
    const device = fake("device");
    const studio = fake("neural");
    const booth = createSwitchingEngine(device.engine);
    booth.switchTo(studio.engine);
    expect(device.engine.dispose).toHaveBeenCalledTimes(1);
    booth.dispose();
    expect(studio.engine.dispose).toHaveBeenCalledTimes(1);
  });
});
