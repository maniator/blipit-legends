import { expect, it } from "vitest";

import { distanceXZ } from "./field";
import { onDeck } from "./sideline";
import { hitsBackstop, landingPoint, sampleBall } from "./trajectory";
import { event, game } from "./transitionFixtures.testHelpers";

it("skips lateral fouls on turf short of the screen, away from either on-deck hitter", () => {
  const foul = event(game, game, { kind: "foul", swung: true });
  const seen = new Set<number>();
  for (let pitchKey = 1; pitchKey < 128 && seen.size < 2; pitchKey++) {
    const play = { ...foul, after: { ...foul.after, pitchKey } };
    const side = Math.sign(landingPoint(play)[0]);
    if (hitsBackstop(play) || seen.has(side)) continue;
    seen.add(side);
    expect(sampleBall(play, 0.515)[1]).toBeLessThan(4.2);
    const first = sampleBall(play, 0.67);
    expect(first).toEqual(landingPoint(play));
    const hop = sampleBall(play, 0.72);
    expect(hop[1]).toBeGreaterThan(0.18);
    expect(Math.abs(hop[0])).toBeGreaterThan(Math.abs(first[0]));
    expect(sampleBall(play, 0.93)[1]).toBeLessThan(0.1);
    for (let i = 36; i < 100; i++) {
      const point = sampleBall(play, i / 100);
      const [x, y, z] = point;
      expect(y).toBeGreaterThan(0.035);
      // Backstop side panel from (18, -6) to (12, -14).
      expect(Math.abs(x) - 0.75 * z).toBeLessThan(22.4);
      expect(distanceXZ(point, onDeck(side > 0 ? 0 : 1))).toBeGreaterThan(3);
      if (i > 38) expect(z).toBeLessThan(0);
    }
  }
  expect(seen.size).toBe(2);
});
