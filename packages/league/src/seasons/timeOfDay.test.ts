import { describe, expect, it } from "vitest";

import { scheduledTimeOfDay } from "./timeOfDay";

describe("scheduledTimeOfDay", () => {
  it("never moves a game that is on somebody's schedule", () => {
    const times = ["1", "2", "3", "4", "5", "6", "7", "8"].map(scheduledTimeOfDay);
    expect(times).toMatchInlineSnapshot(`
      [
        "night",
        "night",
        "night",
        "night",
        "night",
        "night",
        "night",
        "day",
      ]
    `);
  });

  it("plays most games at night, some by day and a few at sunset", () => {
    const count = { day: 0, sunset: 0, night: 0 };
    for (let i = 0; i < 4000; i++) count[scheduledTimeOfDay((i * 7919).toString(36))]++;
    expect(count.night / 4000).toBeCloseTo(0.6, 1);
    expect(count.day / 4000).toBeCloseTo(0.25, 1);
    expect(count.sunset / 4000).toBeCloseTo(0.15, 1);
  });
});
