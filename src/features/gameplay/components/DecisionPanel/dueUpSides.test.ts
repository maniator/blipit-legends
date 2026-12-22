import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import { describeDueUpSides } from "./dueUpSides";

describe("describeDueUpSides", () => {
  it("starts with the batter at the plate, wraps the lineup, and turns switch-hitters around", () => {
    const state = makeState({
      batterIndex: [7, 0],
      lineupOrder: [["a", "b", "c", "d", "e", "f", "g", "h", "i"], []],
      rosterPitchers: [[], ["ace"]],
      handednessByTeam: [{ h: "L", i: "R", a: "S" }, { ace: "R" }],
    });
    expect(describeDueUpSides(state)).toBe("left, right, left");
  });
});
