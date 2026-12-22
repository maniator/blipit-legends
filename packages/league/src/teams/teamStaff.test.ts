import { describe, expect, it } from "vitest";

import { generateLeagueTeams } from "./generateLeagueTeams";
import { LAST_NAMES } from "./nameConstants";
import { shirtNumbers } from "./shirtNumbers";
import { STAFF_ROLES, STAFF_SURNAMES, surnameOf, teamStaff } from "./teamStaff";

const nobody = { names: [], numbers: [] };

describe("teamStaff", () => {
  it("brings back the same people every time", () => {
    expect(teamStaff("ct_a", nobody)).toEqual(teamStaff("ct_a", nobody));
    expect(Object.keys(teamStaff("ct_a", nobody)).sort()).toEqual([...STAFF_ROLES].sort());
  });

  it("never repeats a surname or number on a team, players included", () => {
    const teams = generateLeagueTeams({
      count: 24,
      theme: "mix",
      parity: "mixed",
      masterSeed: "staff",
      autogenSubSeed: "1",
      rosterMinimums: { lineup: 9, bench: 4, startingPitchers: 5, reliefPitchers: 5 },
    });
    for (const { id, roster } of teams) {
      const players = [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers];
      const names = players.map(({ name }) => name);
      const numbers = [...shirtNumbers(id, players).values()];
      const staff = Object.values(teamStaff(id, { names, numbers }));
      const all = [...numbers, ...staff.map(({ number }) => number)];
      expect(new Set(all).size).toBe(all.length);
      const surnames = staff.map(({ name }) => surnameOf(name));
      expect(new Set(surnames).size).toBe(STAFF_ROLES.length);
      for (const name of names) expect(surnames).not.toContain(surnameOf(name));
    }
  });

  it("gives way to a player with the same surname or number, whatever the case", () => {
    const { manager } = teamStaff("ct_a", nobody);
    const names = [`Pat ${surnameOf(manager.name).toUpperCase()}`];
    const after = teamStaff("ct_a", { names, numbers: [manager.number] }).manager;
    expect(surnameOf(after.name)).not.toBe(surnameOf(manager.name));
    expect(after.number).not.toBe(manager.number);
  });

  it("has different people in charge of different teams", () => {
    const managers = Array.from({ length: 48 }, (_, i) => teamStaff(`ct_${i}`, nobody).manager);
    expect(new Set(managers.map(({ name }) => name)).size).toBeGreaterThan(20);
    expect(new Set(managers.map(({ number }) => number)).size).toBeGreaterThan(15);
  });

  it("has surnames that are all different, fit on a shirt and no generated player has", () => {
    expect(new Set(STAFF_SURNAMES).size).toBe(STAFF_SURNAMES.length);
    for (const surname of STAFF_SURNAMES) {
      expect(surname.length).toBeLessThanOrEqual(9);
      expect(LAST_NAMES).not.toContain(surname);
    }
  });

  it("seldom has the same person working for both teams of a game", () => {
    const staffs = Array.from({ length: 60 }, (_, i) =>
      Object.values(teamStaff(`ct_${i}`, nobody)).map(({ name }) => name),
    );
    const all = staffs.flat();
    // 360 people from 2,304 possible names.
    expect(new Set(all).size).toBeGreaterThan(320);
  });
});

it.each([
  ["Sam Ortiz", "Ortiz"],
  ["Ken Hill Jr.", "Hill"],
  ["Ken Hill III", "Hill"],
  ["Alex Reed 23", "Reed"],
  ["Ichi", "Ichi"],
  ["", ""],
])("reads the surname of %s", (name, surname) => {
  expect(surnameOf(name)).toBe(surname);
});
