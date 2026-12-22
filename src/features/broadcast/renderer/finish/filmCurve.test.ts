import { Color, SRGBColorSpace } from "three";
import { describe, expect, it } from "vitest";

import { ATMOSPHERES } from "../ballpark/sky";
import { develop } from "./filmCurve";

/** What the eye is shown, 0 black to 1 white, for light leaving a surface. */
const shown = (light: number): number =>
  new Color().setScalar(develop(light)).getRGB(new Color(), SRGBColorSpace).r;

/** Light off a matte surface turned halfway toward the sun. */
const inSun = (albedo: number, power: number): number => (albedo * power * 0.75) / Math.PI;

const WHITE_CLOTH = 0.72;
const GRASS = 0.07;

describe("film curve", () => {
  it("only ever brightens with more light, and never passes white", () => {
    let last = -1;
    for (let light = 0; light < 20; light += 0.01) {
      const now = develop(light);
      expect(now).toBeGreaterThanOrEqual(last);
      expect(now).toBeLessThanOrEqual(1);
      last = now;
    }
    expect(develop(0)).toBe(0);
  });

  it("shows white uniforms as white, by day and under the lights", () => {
    for (const { sunPower } of Object.values(ATMOSPHERES))
      expect(shown(inSun(WHITE_CLOTH, sunPower))).toBeGreaterThan(0.9);
  });

  it("keeps sunlit grass in the middle of the range", () => {
    const grass = shown(inSun(GRASS, ATMOSPHERES.day.sunPower));
    expect(grass).toBeGreaterThan(0.25);
    expect(grass).toBeLessThan(0.55);
  });

  it("keeps the darkest shade dark", () => {
    expect(shown(0.01)).toBeLessThan(0.1);
  });
});
