import { describe, expect, it } from "vitest";

import { derbyActs } from "./acts";
import { finishLine, leaderAt, planRace, positionsAt, RUNNERS, winnerOf } from "./race";

const seeds = (count: number): string[] =>
  Array.from({ length: count }, (_, i) => `game-${i}:${(i % 9) + 1}`);

const lengthFor = (duration: number): number => {
  const acts = derbyActs(duration);
  return acts.finish - acts.start;
};

describe("the derby", () => {
  it("lets every runner win about equally often", () => {
    const wins = Array.from({ length: RUNNERS }, () => 0);
    for (const seed of seeds(2000)) wins[winnerOf(seed)]! += 1;
    for (const count of wins) {
      expect(count).toBeGreaterThan(430);
      expect(count).toBeLessThan(570);
    }
  });

  it("gives nothing away in the lane order", () => {
    const laneWins = Array.from({ length: RUNNERS }, () => 0);
    for (const seed of seeds(2000)) {
      const race = planRace(seed, 10);
      laneWins[race.lanes.indexOf(race.winner)]! += 1;
    }
    for (const count of laneWins) {
      expect(count).toBeGreaterThan(430);
      expect(count).toBeLessThan(570);
    }
  });

  it("has the same winner whatever the time available", () => {
    for (const seed of seeds(50))
      expect(planRace(seed, lengthFor(4)).winner).toBe(planRace(seed, lengthFor(60)).winner);
  });

  it.each([4, 5, 7, 9, 14, 25, 60])(
    "only ever runs forward, smoothly, in %i seconds",
    (duration) => {
      const step = 1 / 60;
      const moves = { least: 1, most: 0 };
      for (const seed of seeds(40)) {
        const race = planRace(seed, lengthFor(duration));
        let before = positionsAt(race, 0);
        expect(before).toEqual([0, 0, 0, 0]);
        for (let time = step; time < race.length + 1.3; time += step) {
          const now = positionsAt(race, time);
          now.forEach((position, i) => {
            const moved = position - (before[i] as number);
            moves.least = Math.min(moves.least, moved);
            moves.most = Math.max(moves.most, moved);
          });
          before = now;
        }
      }
      expect(moves.least).toBeGreaterThanOrEqual(-1e-9);
      expect(moves.most).toBeLessThan(0.17);
    },
  );

  it("puts the declared winner first to the line, narrowly", () => {
    for (const seed of seeds(500)) {
      const race = planRace(seed, 9);
      const line = finishLine(race);
      const finish = positionsAt(race, race.length);
      expect(leaderAt(race, race.length)).toBe(race.winner);
      expect(Math.max(...positionsAt(race, race.length - 0.02))).toBeLessThan(line);
      const [first, second] = [...finish].sort((a, b) => b - a) as [number, number];
      expect(first - second).toBeGreaterThan(0.1);
      expect(first - second).toBeLessThan(0.5);
    }
  });

  it.each([4, 12, 25])("changes the lead in most %i-second races", (duration) => {
    const all = seeds(300);
    const changed = all.filter((seed) => {
      const race = planRace(seed, lengthFor(duration));
      const early = leaderAt(race, race.length / race.marks.length + 0.3);
      for (let time = race.length / 2; time <= race.length; time += 0.1)
        if (leaderAt(race, time) !== early) return true;
      return leaderAt(race, race.length) !== early;
    });
    expect(changed.length / all.length).toBeGreaterThan(0.6);
  });
});
