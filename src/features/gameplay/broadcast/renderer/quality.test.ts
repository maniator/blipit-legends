import { describe, expect, it } from "vitest";

import { AdaptiveResolution, FrameViability, resolveQuality, targetResolution } from "./quality";

describe("graphics quality", () => {
  it("chooses a conservative device-specific automatic preset", () => {
    expect(resolveQuality("automatic", { coarsePointer: true, width: 1400 })).toBe("medium");
    expect(resolveQuality("automatic", { coarsePointer: false, width: 450 })).toBe("medium");
    expect(resolveQuality("automatic", { coarsePointer: false, width: 1400 })).toBe("high");
    expect(resolveQuality("ultra", { coarsePointer: true, width: 500 })).toBe("ultra");
  });

  it("limits device pixel ratio and render pixel count", () => {
    expect(targetResolution("medium", { pixelRatio: 3, width: 400, height: 300 })).toBe(1.25);
    expect(targetResolution("ultra", { pixelRatio: 2, width: 3840, height: 2160 })).toBeLessThan(1);
    expect(targetResolution("high", { pixelRatio: 1, width: 0, height: 0 })).toBe(1);
  });

  it("falls back only after prolonged unusable performance at minimum resolution", () => {
    const monitor = new FrameViability();
    for (let i = 0; i < 50; i++) expect(monitor.observe(300, false)).toBe(true);
    for (let i = 0; i < 49; i++) expect(monitor.observe(300, true)).toBe(true);
    expect(monitor.observe(300, true)).toBe(false);
    expect(monitor.observe(16, true)).toBe(true);
  });

  it.each([60, 30])("recovers at actual capped %i FPS after sustained slowdown", (fps) => {
    const resolution = new AdaptiveResolution(1.5, fps);
    const budget = 1000 / fps;
    for (let i = 0; i < 40; i++) resolution.observe(budget * 1.45);
    const lowered = resolution.value;
    expect(lowered).toBeLessThan(1.5);

    // One or two good windows do not immediately reverse the downgrade.
    for (let i = 0; i < 119; i++) {
      expect(resolution.observe(budget * (i % 2 ? 0.99 : 1.03))).toBe(false);
      expect(resolution.value).toBe(lowered);
    }
    expect(resolution.observe(budget)).toBe(true);
    expect(resolution.value).toBeGreaterThan(lowered);

    // Every final fractional change is applied, including the exact ceiling.
    for (let i = 0; i < 600; i++) resolution.observe(budget);
    expect(resolution.value).toBe(1.5);
  });

  it("does not oscillate from isolated hitches or a sustained near-miss cadence", () => {
    const resolution = new AdaptiveResolution(1.5, 60);
    const budget = 1000 / 60;
    resolution.observe(350);
    for (let i = 0; i < 39; i++) resolution.observe(budget);
    expect(resolution.value).toBe(1.5);

    for (let i = 0; i < 40; i++) resolution.observe(budget * 1.45);
    const lowered = resolution.value;
    expect(lowered).toBeLessThan(1.5);
    // Neutral windows reset recovery and never reduce the ratio further.
    for (let cycle = 0; cycle < 4; cycle++) {
      for (let i = 0; i < 80; i++) resolution.observe(budget);
      for (let i = 0; i < 40; i++) resolution.observe(budget * 1.15);
      expect(resolution.value).toBe(lowered);
    }
  });

  it("sustained slow frame rate lowers resolution, fast frame rate restores it", () => {
    const resolution = new AdaptiveResolution(1.5, 60);
    for (let i = 0; i < 40; i++) resolution.observe(45);
    expect(resolution.value).toBeLessThan(1.5);
    const lowered = resolution.value;
    for (let i = 0; i < 180; i++) resolution.observe(9);
    expect(resolution.value).toBeGreaterThan(lowered);
    expect(resolution.value).toBeLessThanOrEqual(1.5);
  });
});
