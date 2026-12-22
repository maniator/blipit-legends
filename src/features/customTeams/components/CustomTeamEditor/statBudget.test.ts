import { describe, expect, it } from "vitest";

import {
  HITTER_STAT_CAP,
  hitterStatTotal,
  isHitterOverCap,
  maxFielding,
  PITCHER_STAT_CAP,
  pitcherRemaining,
  pitcherStatTotal,
} from "./statBudget";

describe("hitterStatTotal", () => {
  it("adds contact, power, speed and half of fielding", () => {
    expect(hitterStatTotal({ contact: 50, power: 60, speed: 40, fielding: 60 })).toBe(180);
    expect(hitterStatTotal({ contact: 50, power: 60, speed: 40, fielding: 0 })).toBe(150);
    expect(hitterStatTotal({ contact: 100, power: 100, speed: 100, fielding: 100 })).toBe(350);
  });
});

describe("pitcherStatTotal", () => {
  it("returns sum of velocity + control + movement", () => {
    expect(pitcherStatTotal(60, 55, 45)).toBe(160);
    expect(pitcherStatTotal(0, 0, 0)).toBe(0);
    expect(pitcherStatTotal(100, 100, 100)).toBe(300);
  });
});

describe("isHitterOverCap", () => {
  const bat = { contact: 50, power: 50, speed: 50 };

  it("leaves 150 for the bat with an average glove", () => {
    expect(isHitterOverCap({ ...bat, fielding: 60 }, 60)).toBe(false);
    expect(isHitterOverCap({ ...bat, contact: 51, fielding: 60 }, 60)).toBe(true);
  });

  it("trades bat for glove two for one, both ways", () => {
    expect(isHitterOverCap({ contact: 45, power: 45, speed: 40, fielding: 100 }, 60)).toBe(false);
    expect(isHitterOverCap({ contact: 60, power: 60, speed: 60, fielding: 0 }, 60)).toBe(false);
  });

  it("allows the glove a player came with, but no better one", () => {
    expect(isHitterOverCap({ ...bat, fielding: 82 }, 82)).toBe(false);
    expect(isHitterOverCap({ ...bat, fielding: 83 }, 82)).toBe(true);
    expect(isHitterOverCap({ ...bat, contact: 51, fielding: 82 }, 82)).toBe(true);
  });
});

describe("maxFielding", () => {
  it("is the highest fielding the cap accepts", () => {
    for (const [speed, given] of [
      [50, 60],
      [50, 82],
      [41, 40],
      [10, 40],
    ]) {
      const stats = { contact: 50, power: 50, speed, fielding: 0 };
      const max = maxFielding(stats, given) as number;
      expect(isHitterOverCap({ ...stats, fielding: max }, given)).toBe(false);
      if (max < 100) expect(isHitterOverCap({ ...stats, fielding: max + 1 }, given)).toBe(true);
    }
  });

  it("has no answer when lowering the glove isn't the only way out", () => {
    expect(maxFielding({ contact: 60, power: 60, speed: 60, fielding: 50 }, 50)).toBeNull();
  });
});

describe("pitcherRemaining", () => {
  it("returns positive value when under cap", () => {
    const remaining = pitcherRemaining(40, 40, 40);
    expect(remaining).toBe(PITCHER_STAT_CAP - 120);
    expect(remaining).toBeGreaterThan(0);
  });

  it("returns zero when exactly at cap", () => {
    // PITCHER_STAT_CAP is 160; use values that sum to 160
    expect(pitcherRemaining(60, 50, 50)).toBe(0);
  });

  it("returns negative value when over cap", () => {
    const remaining = pitcherRemaining(70, 70, 70);
    expect(remaining).toBeLessThan(0);
  });
});

describe("cap constants", () => {
  it("HITTER_STAT_CAP is 180", () => {
    expect(HITTER_STAT_CAP).toBe(180);
  });

  it("PITCHER_STAT_CAP is 160", () => {
    expect(PITCHER_STAT_CAP).toBe(160);
  });
});
