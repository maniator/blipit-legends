import type { WebGLRenderer } from "three";
import { Color, CustomToneMapping, ShaderChunk, SRGBColorSpace } from "three";
import { describe, expect, it } from "vitest";

import { ATMOSPHERES } from "../ballpark/sky";
import { develop, loadFilm, UNDEVELOPED } from "./filmCurve";

/** What the eye is shown, 0 black to 1 white, for light leaving a surface. */
const shown = (light: number): number =>
  new Color().setScalar(develop(light)).getRGB(new Color(), SRGBColorSpace).r;

/** Light off a matte surface turned halfway toward the sun. */
const inSun = (albedo: number, power: number): number => (albedo * power * 0.75) / Math.PI;

const WHITE_CLOTH = 0.72;
const GRASS = 0.07;

/** Runs one of the curve's shader functions here, on a single channel. */
const run = (glsl: string, name: string): ((c: number) => number) => {
  const body = new RegExp(`vec3 ${name}\\( ?vec3 (\\w+) ?\\) \\{([^}]*)\\}`).exec(glsl);
  if (!body) throw new Error(`${name} is not in the shader`);
  const js = body[2].replace(/vec3 (\w+) =/g, "var $1 =").replace(/vec3\(/g, "(");
  return new Function(
    body[1],
    `const { pow, max, min, exp, log } = Math, toneMappingExposure = 1;
     const step = (edge, x) => (x < edge ? 0 : 1), mix = (a, b, k) => a * (1 - k) + b * k;
     const clamp = (x, a, b) => min(b, max(a, x));
     ${js}`,
  ) as (c: number) => number;
};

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
      expect(shown(inSun(WHITE_CLOTH, sunPower))).toBeGreaterThan(0.96);
  });

  it("lets sunlit skin keep its color instead of glowing", () => {
    const { sunPower } = ATMOSPHERES.day;
    expect(shown(inSun(0.42, sunPower))).toBeLessThan(0.95);
  });

  it("keeps sunlit grass in the middle of the range", () => {
    const grass = shown(inSun(GRASS, ATMOSPHERES.day.sunPower));
    expect(grass).toBeGreaterThan(0.25);
    expect(grass).toBeLessThan(0.55);
  });

  it("keeps the darkest shade dark", () => {
    expect(shown(0.01)).toBeLessThan(0.1);
  });

  it("is what the graphics card draws with, not only what these tests calculate", () => {
    const renderer = {} as WebGLRenderer;
    loadFilm(renderer);
    // A second game in the same visit must not lose it.
    loadFilm(renderer);
    expect(renderer.toneMapping).toBe(CustomToneMapping);
    const drawn = run(ShaderChunk.tonemapping_pars_fragment, "CustomToneMapping");
    for (const light of [0, 0.02, 0.18, 0.6, 1.3, 5]) {
      expect(drawn(light)).toBeCloseTo(develop(light), 3);
    }
  });

  it("gives a photographed sky back as it was taken", () => {
    const undeveloped = run(UNDEVELOPED, "undeveloped");
    for (const tone of [0.01, 0.2, 0.49, 0.6, 0.9, 0.98]) {
      expect(develop(undeveloped(tone))).toBeCloseTo(tone, 2);
    }
  });
});
