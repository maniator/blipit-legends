import { describe, expect, it } from "vitest";

import { AVERAGE_FIELDING, estimatedFielding } from "./fielding";

describe("estimatedFielding", () => {
  it("never changes for a player, and averages out across a league", () => {
    const ratings = Array.from({ length: 5000 }, (_, i) => estimatedFielding(`player-${i}`));
    expect(estimatedFielding("player-7")).toBe(ratings[7]);
    expect(Math.min(...ratings)).toBeGreaterThanOrEqual(38);
    expect(Math.max(...ratings)).toBeLessThanOrEqual(82);
    const mean = ratings.reduce((a, b) => a + b, 0) / ratings.length;
    expect(Math.abs(mean - AVERAGE_FIELDING)).toBeLessThan(1);
  });

  it("is average when there is no player", () => {
    expect(estimatedFielding("")).toBe(AVERAGE_FIELDING);
  });
});
