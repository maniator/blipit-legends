import { expect, it } from "vitest";

import { PITCH_CONTACT, RELEASE } from "./battery";
import { hittingPlan } from "./hitting";
import { sampleBroadcastPlay } from "./movement";
import { sampleBall } from "./trajectory";
import { event, game } from "./transitionFixtures.testHelpers";
import type { Vec3 } from "./types";

it("shares a varied reproducible crossing with the bat without tipping the result", () => {
  const locations: Vec3[] = [];
  const approaches = new Set();
  for (let pitchKey = 1; pitchKey <= 36; pitchKey++) {
    const before = { ...game, pitchKey };
    const pitchType = pitchKey % 2 ? "fastball" : "curveball";
    const play = event(before, game, { kind: "single", contact: "line", pitchType });
    const out = event(before, game, { kind: "groundout", contact: "ground", pitchType });
    const hit = hittingPlan(play);
    locations.push(hit.location);
    approaches.add(hit.approach);
    expect(hittingPlan(out)).toEqual(hit);
    expect(sampleBall(out, RELEASE + 0.06)).toEqual(sampleBall(play, RELEASE + 0.06));
    const contact = sampleBroadcastPlay(play, PITCH_CONTACT);
    expect(contact.ball).toEqual(hit.location);
    expect(contact.players.find((p) => p.role === "batter")?.hands?.hitting).toEqual(hit);
    for (const dt of [-0.000001, 0.000001]) {
      const point = sampleBall(play, PITCH_CONTACT + dt);
      for (const [i, x] of point.entries())
        expect(Math.abs(x - hit.location[i])).toBeLessThan(0.001);
    }
    expect(hittingPlan({ ...play, before: { ...play.before, strikes: 2 } }).approach).toBe(
      "protect",
    );
  }
  const range = (i: number) => {
    const values = locations.map((v) => v[i]);
    return Math.max(...values) - Math.min(...values);
  };
  expect(range(0)).toBeGreaterThan(0.245);
  expect(range(1)).toBeGreaterThan(0.27);
  expect(range(2)).toBeGreaterThan(0.12);
  expect(approaches).toEqual(new Set(["drive", "contact"]));
});
