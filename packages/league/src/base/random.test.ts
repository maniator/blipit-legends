import { describe, expect, it } from "vitest";

import { seededRandom } from "./random";

describe("seededRandom", () => {
  // Every generated team and schedule depends on these. A change here changes all of them.
  it("keeps giving the same numbers for a seed", () => {
    const next = seededRandom(42);
    expect([next(), next(), next()]).toEqual([
      0.6011037519201636, 0.44829055899754167, 0.8524657934904099,
    ]);
  });
});
