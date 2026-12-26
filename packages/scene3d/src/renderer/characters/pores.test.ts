import { ShaderChunk } from "three";
import { describe, expect, it } from "vitest";

import { createPores } from "./pores";
import { BRIMS } from "./skinMaterial";

describe("skin detail", () => {
  it("draws the same pores every time, without a download", () => {
    const [a, b] = [createPores(), createPores()];
    expect(a.image.data).toEqual(b.image.data);
    expect(a.image.width).toBe(a.image.height);
  });

  it("leaves skin level on average, so pores never tilt a whole face toward the light", () => {
    const data = createPores().image.data as Uint8Array;
    for (const channel of [0, 1]) {
      let sum = 0;
      for (let i = channel; i < data.length; i += 4) sum += data[i];
      expect(Math.abs(sum / (data.length / 4) - 127.5)).toBeLessThan(2);
    }
  });

  it("shades every hat's wearer from a brim that reaches past the forehead", () => {
    for (const { shape, width } of Object.values(BRIMS)) {
      expect(shape[3]).toBeGreaterThan(0.12);
      expect(width).toBeGreaterThan(0.06);
    }
  });

  it("still finds the shadow noise it takes out of three's shader", () => {
    expect(ShaderChunk.shadowmap_pars_fragment).toContain(
      "interleavedGradientNoise( gl_FragCoord.xy ) * PI2",
    );
  });
});
