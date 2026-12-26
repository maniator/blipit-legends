import { describe, expect, it, vi } from "vitest";

import type { TeamLook } from "../../types";
import { buildSeats } from "../stands";
import { ATTENDANCE, Pattern, seatCrowd } from "./people";

const teams: readonly [TeamLook, TeamLook] = [
  { primary: "#1f4e8c", secondary: "#f2b632", home: false, abbreviation: "HAR" },
  { primary: "#a3262e", secondary: "#f4efe4", home: true, abbreviation: "OAK" },
];
const seats = buildSeats();
const people = seatCrowd(seats, 7, "high", teams);

// Thousands of seats and people take a while on a busy build machine.
vi.setConfig({ testTimeout: 300_000 });

describe("seatCrowd", () => {
  it.each(["low", "medium", "high", "ultra"] as const)("sells about the right share at %s", (q) => {
    const crowd = q === "high" ? people : seatCrowd(seats, 7, q, teams);
    expect(crowd.length).toBeGreaterThan(ATTENDANCE[q] * 0.75);
    expect(crowd.length).toBeLessThan(ATTENDANCE[q] * 1.25);
  });

  it("offers both rosters in all six colors alongside street clothes and club gear", () => {
    const withPlayers = (team: TeamLook): TeamLook => ({
      ...team,
      fanShirts: [
        { name: "Lee", number: 7 },
        { name: "Diaz", number: 21 },
      ],
    });
    const clubs = [withPlayers(teams[0]), withPlayers(teams[1])] as const;
    const crowd = seatCrowd(seats, 7, "high", clubs);
    expect(crowd.some((p) => p.pattern === Pattern.own)).toBe(true);
    for (const side of [0, 1]) {
      const fans = crowd.filter((p) => p.loyal && p.supports === side);
      expect(fans.some((p) => p.pattern === Pattern.logo)).toBe(true);
      expect(fans.some((p) => p.pattern === Pattern.sweater)).toBe(true);
      for (const slot of [0, 1]) {
        const jerseys = fans.filter((p) => p.player === slot);
        expect(new Set(jerseys.map((p) => p.colors.shirt.getHexString()))).toEqual(
          new Set(["1f4e8c", "f2b632", "a3262e", "f4efe4", "e9e8e4", "9ea2a7"]),
        );
      }
    }
  });

  it("puts one person in a seat, section by section", () => {
    expect(new Set(people.map((p) => p.seat)).size).toBe(people.length);
    for (let i = 1; i < people.length; i++) {
      expect(people[i]!.seat.section).toBeGreaterThanOrEqual(people[i - 1]!.seat.section);
    }
  });

  it("seats the same crowd for the same park and a different one elsewhere", () => {
    // Comparing text is far quicker than walking 15,000 nested objects.
    const text = (seed: number): string => JSON.stringify(seatCrowd(seats, seed, "high", teams));
    expect(text(7) === JSON.stringify(people)).toBe(true);
    expect(text(8) === JSON.stringify(people)).toBe(false);
  });

  it("mixes every age, sex and build", () => {
    const share = Array.from({ length: 17 }, () => 0);
    for (const p of people) share[p.body]!++;
    for (const count of share) expect(count / people.length).toBeGreaterThan(0.015);
    expect(Math.max(...share) / people.length).toBeLessThan(0.12);
  });

  it("rarely seats look-alikes side by side", () => {
    const look = (i: number): string => {
      const { body, pattern, colors } = people[i]!;
      return [body, pattern, colors.shirt.getHex(), colors.cap.getHex()].join();
    };
    let twins = 0;
    for (let i = 1; i < people.length; i++) if (look(i) === look(i - 1)) twins++;
    expect(twins / people.length).toBeLessThan(0.002);
  });

  it("gathers visiting fans behind their own dugout", () => {
    const visitors = (left: boolean): number => {
      const area = people.filter(
        (p) => p.seat.y < 9 && p.seat.z > -25 && (left ? p.seat.x < -14 : p.seat.x > 14),
      );
      return area.filter((p) => p.supports === 0).length / area.length;
    };
    expect(visitors(true)).toBeGreaterThan(0.35);
    expect(visitors(false)).toBeLessThan(0.2);
  });

  it("points friends at one another", () => {
    const pairs = people.filter((p) => p.friend !== 0).length;
    expect(pairs / people.length).toBeGreaterThan(0.5);
  });
});
