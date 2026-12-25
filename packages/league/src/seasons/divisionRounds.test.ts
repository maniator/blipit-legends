import { describe, expect, it } from "vitest";

import { seededRandom } from "../base";
import { divisionRounds } from "./divisionRounds";

const NORTH = ["n1", "n2", "n3", "n4"];
const SOUTH = ["s1", "s2", "s3", "s4"];
const TEAMS = [...NORTH, ...SOUTH];

const roundsOf = (seed: number) => divisionRounds([NORTH, SOUTH], seededRandom(seed));

/** The series of one team, in order. */
const seriesOf = (team: string, rounds: ReturnType<typeof roundsOf>) =>
  rounds.map((round) => {
    const own = round.filter(({ home, away }) => home === team || away === team);
    expect(own).toHaveLength(1);
    const [{ home, away }] = own;
    return { isHome: home === team, opponent: home === team ? away : home };
  });

describe("divisionRounds", () => {
  it("meets rivals four times and the others twice, half of them at home, for any seed", () => {
    for (let seed = 0; seed < 100; seed++) {
      const rounds = roundsOf(seed);
      expect(rounds).toHaveLength(20);
      for (const team of TEAMS) {
        const series = seriesOf(team, rounds);
        for (const opponent of TEAMS.filter((other) => other !== team)) {
          const meetings = series.filter((s) => s.opponent === opponent);
          const areRivals = team[0] === opponent[0];
          expect(meetings).toHaveLength(areRivals ? 4 : 2);
          expect(meetings.filter(({ isHome }) => isHome)).toHaveLength(areRivals ? 2 : 1);
        }
      }
    }
  }, 60_000);

  it("never keeps a team home or away for a third series, or on the same opponent", () => {
    for (let seed = 0; seed < 100; seed++) {
      const rounds = roundsOf(seed);
      for (const team of TEAMS) {
        const series = seriesOf(team, rounds);
        series.forEach(({ isHome, opponent }, i) => {
          expect(opponent).not.toBe(series[i + 1]?.opponent);
          const isLongStay = series[i + 1]?.isHome === isHome && series[i + 2]?.isHome === isHome;
          expect(isLongStay).toBe(false);
        });
      }
    }
  }, 60_000);

  it("follows from the seed", () => {
    expect(roundsOf(7)).toEqual(roundsOf(7));
    expect(new Set([1, 2, 3, 4, 5].map((seed) => JSON.stringify(roundsOf(seed)))).size).toBe(5);
  });

  it("refuses other sizes", () => {
    expect(() => divisionRounds([NORTH], Math.random)).toThrow("two divisions of four");
    expect(() => divisionRounds([NORTH, ["s1"]], Math.random)).toThrow("two divisions of four");
  });
});
