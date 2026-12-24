import { describe, expect, it } from "vitest";

import { renderFieldSound, SOUND_IDS } from "./fieldSounds";

const RATE = 16000;

describe("field sounds", () => {
  it.each(SOUND_IDS)("%s is clean, repeatable and varied", (sound) => {
    const first = renderFieldSound(sound, 0, RATE);
    const peak = first.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
    expect(first.every(Number.isFinite)).toBe(true);
    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThanOrEqual(0.96);
    expect(Math.abs(first[first.length - 1])).toBeLessThan(0.001);
    expect(renderFieldSound(sound, 0, RATE)).toEqual(first);
    expect(renderFieldSound(sound, 1, RATE)).not.toEqual(first);
  });

  it("lands contact at once, so it meets the picture", () => {
    for (const sound of ["bat_solid", "bat_foul", "glove_pop"] as const) {
      const samples = renderFieldSound(sound, 0, RATE);
      const peak = samples.reduce(
        (best, v, i) => (Math.abs(v) > Math.abs(samples[best]) ? i : best),
        0,
      );
      expect(peak / RATE).toBeLessThan(0.012);
    }
  });
});
