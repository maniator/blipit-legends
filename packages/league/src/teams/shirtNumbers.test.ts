import { describe, expect, it } from "vitest";

import { isShirtNumber, shirtNumbers, shirtNumbersAfterMoves } from "./shirtNumbers";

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

describe("shirtNumbersAfterMoves", () => {
  const home = [
    { id: "pl_m", jerseyNumber: 24 },
    { id: "pl_z", jerseyNumber: 7 },
  ];

  it("lets a traded player keep a number that is free on the new team", () => {
    const traded = { id: "pl_a", jerseyNumber: 42 };
    const numbers = shirtNumbersAfterMoves("ct_a", [traded, ...home], home);
    expect(Object.fromEntries(numbers)).toEqual({ pl_m: 24, pl_z: 7, pl_a: 42 });
  });

  it("gives a traded player a new number when it is taken, wherever they are listed", () => {
    const traded = { id: "pl_a", jerseyNumber: 24 };
    for (const roster of [
      [traded, ...home],
      [...home, traded],
    ]) {
      const numbers = shirtNumbersAfterMoves("ct_a", roster, home);
      expect(numbers.get("pl_m")).toBe(24);
      expect(isShirtNumber(numbers.get("pl_a"))).toBe(true);
      expect(new Set(numbers.values()).size).toBe(3);
    }
  });

  it("frees the number of a player who left", () => {
    const traded = { id: "pl_a", jerseyNumber: 24 };
    expect(shirtNumbersAfterMoves("ct_a", [traded, home[1]], home).get("pl_a")).toBe(24);
  });

  it("swaps two teammates' numbers", () => {
    const swapped = [
      { id: "pl_m", jerseyNumber: 7 },
      { id: "pl_z", jerseyNumber: 24 },
    ];
    expect(Object.fromEntries(shirtNumbersAfterMoves("ct_a", swapped, home))).toEqual({
      pl_m: 7,
      pl_z: 24,
    });
  });

  it("leaves a number alone that the new roster doesn't mention, unless a teammate took it", () => {
    const [m, z] = [{ id: "pl_m" }, { id: "pl_z" }];
    expect(shirtNumbersAfterMoves("ct_a", [m, z], home).get("pl_m")).toBe(24);
    const taken = shirtNumbersAfterMoves("ct_a", [m, { ...z, jerseyNumber: 24 }], home);
    expect(taken.get("pl_z")).toBe(24);
    expect(taken.get("pl_m")).not.toBe(24);
  });
});
