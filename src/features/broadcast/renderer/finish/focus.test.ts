import { describe, expect, it } from "vitest";

import { focusFor } from "./focus";
import { SHARP } from "./optics";

/** Share of the picture's height that something at `z` spreads to either side. */
const spread = (metres: number, fov: number, z: number): number =>
  focusFor(metres, fov).blur * (1 - metres / z);

describe("focusFor", () => {
  it("throws the stands out of focus on a tight close-up", () => {
    expect(spread(8, 6.8, 60) * 1080).toBeGreaterThan(8);
  });

  it("softens the fans behind the plate a little from center field, and no more", () => {
    const pixels = spread(110, 2.8, 138) * 1080;
    expect(pixels).toBeGreaterThan(1);
    expect(pixels).toBeLessThan(4);
  });

  it("keeps a wide view of the whole field sharp", () => {
    expect(spread(80, 40, 400) * 1080).toBeLessThan(1);
  });

  it("keeps the outfield wall sharp behind a play in the infield", () => {
    expect(spread(55, 16, 120)).toBeLessThan(SHARP);
  });

  it("focuses on the subject", () => {
    expect(focusFor(23, 12).metres).toBe(23);
  });
});
