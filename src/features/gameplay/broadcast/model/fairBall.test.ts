import { expect, it } from "vitest";

import { CONTACT, PITCH_CONTACT } from "./battery";
import { assignments } from "./coverage";
import { distanceXZ, HOME } from "./field";
import { sampleBroadcastPlay } from "./movement";
import { landingPoint, selectedFielder } from "./spray";
import { sampleBall } from "./trajectory";
import { event, game } from "./transitionFixtures.testHelpers";

it("drives through the infield, bounds, slows and rolls before a pickup", () => {
  const play = event(game, game, { kind: "single", contact: "ground" });
  const [fielder] = assignments(play);
  const turf = sampleBall(play, 0.67);
  expect(turf[1]).toBeLessThan(0.06);
  expect(distanceXZ(turf, fielder.pocket)).toBeGreaterThan(8);
  expect(distanceXZ(sampleBall(play, 0.45), CONTACT)).toBeGreaterThan(
    distanceXZ(sampleBall(play, 0.67), sampleBall(play, 0.58)),
  );
  expect(distanceXZ(sampleBall(play, 0.75), turf)).toBeGreaterThan(
    distanceXZ(sampleBall(play, 0.82), sampleBall(play, 0.74)),
  );
  expect(sampleBall(play, fielder.catchAt)).toEqual(fielder.pocket);
  expect(selectedFielder(play)?.slot).toMatch(/^[CLR]F$/);
});

it("lets the grass and wall change the ball's course before the glove arrives", () => {
  const initial = event(game, game, { kind: "triple", contact: "line" });
  for (let pitchKey = 0; pitchKey < 18; pitchKey++) {
    const play = { ...initial, after: { ...initial.after, pitchKey } };
    const [fielder] = assignments(play);
    const landing = landingPoint(play);
    expect(distanceXZ(sampleBall(play, 0.67), landing)).toBeLessThan(0.001);
    const samples = Array.from({ length: 101 }, (_, i) => sampleBall(play, 0.67 + i / 500));
    const far = samples.reduce((a, b) => (distanceXZ(a, HOME) > distanceXZ(b, HOME) ? a : b));
    expect(distanceXZ(far, landing)).toBeGreaterThan(8);
    expect(distanceXZ(far, HOME) - distanceXZ(fielder.pocket, HOME)).toBeGreaterThan(2);
    for (const [i, point] of samples.entries()) {
      const [x, y, z] = point;
      const wall = 121.92 - 25.91 * (Math.abs(Math.atan2(x, z)) / (Math.PI / 4)) ** 1.7;
      expect(distanceXZ(point, HOME)).toBeLessThan(wall);
      expect(y).toBeGreaterThan(0.03);
      if (i) expect(distanceXZ(point, samples[i - 1])).toBeLessThan(1.8);
    }
    expect(samples.at(-1)).toEqual(fielder.pocket);
  }
});

it("shows spin in flight with no change of endpoint at the glove", () => {
  const play = event(game, game, { kind: "flyout", contact: "deep" });
  const end = landingPoint(play);
  const [x, y, z] = sampleBall(play, (PITCH_CONTACT + 0.67) / 2);
  const cross = (x - CONTACT[0]) * (end[2] - CONTACT[2]) - (z - CONTACT[2]) * (end[0] - CONTACT[0]);
  expect(Math.abs(cross) / distanceXZ(CONTACT, end)).toBeGreaterThan(0.3);
  expect(y).toBeGreaterThan(22);
  expect(sampleBall(play, 0.67)).toEqual(end);
  expect(distanceXZ(sampleBall(play, 0.669999), end)).toBeLessThan(0.001);
});

it("keeps the shortest bunt on the infield and charges it", () => {
  const play = event(game, game, {
    kind: "groundout",
    bunt: true,
    contact: "ground",
    forceBase: 1,
  });
  const [collector] = assignments(play);
  const fielder = sampleBroadcastPlay(play, 0.6).players.find((p) => p.id === collector.player.id)!;
  expect(distanceXZ(collector.pocket, HOME)).toBeLessThan(18);
  expect(distanceXZ(fielder.position, HOME)).toBeLessThan(
    distanceXZ(collector.player.position, HOME),
  );
  expect(sampleBall(play, collector.catchAt)).toEqual(collector.pocket);
});
