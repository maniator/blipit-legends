import { describe, expect, it } from "vitest";

import { CAPS, capsAt, finalSlot, planShuffle } from "./shuffle";

const seeds = Array.from({ length: 400 }, (_, i) => `game-${i}`);

describe("find the ball", () => {
  it.each([1.7, 6, 14, 45])("follows honestly from first cap to last in %f seconds", (seconds) => {
    for (const seed of seeds.slice(0, 80)) {
      const plan = planShuffle(seed, seconds);
      let before = capsAt(plan, 0);
      let farthest = 0;
      expect(before.map(({ slot }) => slot)).toEqual([0, 1, 2]);
      const steps = Math.ceil(seconds * 60);
      for (let i = 1; i <= steps; i++) {
        const now = capsAt(plan, i / steps);
        // No cap ever jumps, so whoever watches the ball's cap ends at the right one.
        now.forEach(({ slot }, cap) => {
          farthest = Math.max(farthest, Math.abs(slot - before[cap]!.slot));
        });
        before = now;
      }
      expect(farthest).toBeLessThan(0.12);
      expect(before[plan.ball]?.slot).toBe(finalSlot(plan));
      expect(before.map(({ slot }) => slot).sort()).toEqual([0, 1, 2]);
    }
  });

  it("never lets two caps pass through each other", () => {
    const plan = planShuffle("game", 12);
    for (let i = 0; i <= 2000; i++) {
      const spots = capsAt(plan, i / 2000);
      for (let a = 0; a < CAPS; a++)
        for (let b = a + 1; b < CAPS; b++) {
          const [one, two] = [spots[a]!, spots[b]!];
          expect(Math.abs(one.slot - two.slot) + Math.abs(one.near - two.near)).toBeGreaterThan(
            0.5,
          );
        }
    }
  });

  it("ends in every slot about equally often", () => {
    const ends = [0, 0, 0];
    for (let i = 0; i < 1500; i++) ends[finalSlot(planShuffle(`game-${i}`, 8))]! += 1;
    for (const count of ends) expect(Math.abs(count - 500)).toBeLessThan(75);
  });
});
