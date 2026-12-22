import { describe, expect, it } from "vitest";

import { isShirtNumber, shirtNumbers } from "./shirtNumbers";

const people = (count: number, prefix = "pl_") =>
  Array.from({ length: count }, (_, i) => ({ id: `${prefix}${i}` }));

describe("shirtNumbers", () => {
  it("gives nobody on a team the same number, on two hundred teams", () => {
    for (let team = 0; team < 200; team++) {
      const numbers = [...shirtNumbers(`ct_${team}`, people(25)).values()];
      expect(new Set(numbers).size).toBe(25);
      expect(numbers.every((n) => n >= 1 && n <= 68)).toBe(true);
    }
  });

  it("gives the same numbers whatever order the roster is in", () => {
    const roster = people(25);
    const numbers = shirtNumbers("ct_a", roster);
    expect(new Map([...shirtNumbers("ct_a", [...roster].reverse())].sort())).toEqual(
      new Map([...numbers].sort()),
    );
  });

  it("leaves saved numbers alone and draws others around them", () => {
    const saved = people(20).map(({ id }, i) => ({ id, jerseyNumber: i }));
    const numbers = shirtNumbers("ct_a", [...people(20, "new_"), ...saved]);
    for (const { id, jerseyNumber } of saved) expect(numbers.get(id)).toBe(jerseyNumber);
    expect(new Set(numbers.values()).size).toBe(40);
  });

  it("lets the first of two with the same saved number keep it", () => {
    const numbers = shirtNumbers("ct_a", [
      { id: "z_was_here", jerseyNumber: 24 },
      { id: "a_newcomer", jerseyNumber: 24 },
    ]);
    expect(numbers.get("z_was_here")).toBe(24);
    expect(numbers.get("a_newcomer")).not.toBe(24);
  });

  it("draws for players whose saved number can't be worn", () => {
    const odd = [-1, 100, 4.5, NaN, null].map((jerseyNumber, i) => ({ id: `${i}`, jerseyNumber }));
    for (const number of shirtNumbers("ct_a", odd).values())
      expect(isShirtNumber(number)).toBe(true);
    expect([0, 99].every(isShirtNumber)).toBe(true);
  });

  it("uses every number before two have to share", () => {
    expect(new Set(shirtNumbers("ct_a", people(99)).values()).size).toBe(99);
    expect(shirtNumbers("ct_a", people(120)).size).toBe(120);
  });
});
