import { expect, it } from "vitest";

import { assignments } from "./coverage";
import { distanceXZ } from "./field";
import { fieldPlayer } from "./fielding";
import { setInBox } from "./plateExchange";
import { landingPoint } from "./spray";
import { event, game } from "./transitionFixtures.testHelpers";

it("spreads pop flies around the infield without changing the simulation", () => {
  const baseline = event(game, game, { kind: "flyout", contact: "pop" });
  const fielders = new Set<string>();
  let onMound = 0;
  for (let pitchKey = 1; pitchKey <= 300; pitchKey++) {
    const play = { ...baseline, after: { ...baseline.after, pitchKey } };
    const [a] = assignments(play);
    expect(a.pocket).toEqual(landingPoint(play));
    expect(distanceXZ(a.pocket, a.player.position)).toBeLessThan(19.51);
    if (a.player.role === "pitcher") onMound++;
    else if (a.player.slot) fielders.add(a.player.slot);
  }
  expect([...fielders].sort()).toEqual(["1B", "2B", "3B", "SS"]);
  expect(onMound).toBeGreaterThan(0);
  expect(onMound).toBeLessThan(100);
});

it("brakes and opens toward home before picking up a double without snapping around", () => {
  const baseline = event(game, game, { kind: "double", contact: "line" });
  for (let pitchKey = 1; pitchKey <= 36; pitchKey++) {
    const play = { ...baseline, after: { ...baseline.after, pitchKey } };
    const [a] = assignments(play);
    const arrival = a.catchAt - 0.048;
    const at = (p: number) => fieldPlayer(a, p, play);
    const last = at(arrival - 0.003);
    expect(last.motion).toBe("run");
    expect(last.strideWeight).toBeLessThan(0.15);
    expect(distanceXZ(last.position, at(arrival).position)).toBeLessThan(0.02);
    for (let i = 1; i <= 100; i++) {
      const heading = at(arrival - 0.003 * i).heading - at(arrival - 0.003 * (i - 1)).heading;
      expect(Math.abs(Math.atan2(Math.sin(heading), Math.cos(heading)))).toBeLessThan(0.2);
    }
    expect(at(a.catchAt).hands?.glove).toEqual(a.pocket);
  }
});

it("varies repeat visits at the brim but settles the same hitter at the same spot", () => {
  const hitter = event(game, game).before.players.find((p) => p.role === "batter")!;
  const takes = Array.from({ length: 11 }, (_, i) => setInBox(hitter, 0.23, i));
  expect(takes.every((t) => t.motion === "adjust-helmet" && t.hands?.carryBat)).toBe(true);
  expect(new Set(takes.map((t) => t.motionProgress)).size).toBeGreaterThan(6);
  expect(setInBox(hitter, 0.23, 1)).toEqual(takes[1]);
  expect(setInBox(hitter, 1, 1)).toEqual(setInBox(hitter, 1, 7));
});
