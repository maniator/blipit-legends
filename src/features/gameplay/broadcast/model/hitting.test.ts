import { expect, it } from "vitest";

import { PITCH_CONTACT, RELEASE, sampleBattery } from "./battery";
import { hittingPlan } from "./hitting";
import { sampleBroadcastPlay } from "./movement";
import { sampleBall } from "./trajectory";
import { event, game } from "./transitionFixtures.testHelpers";
import type { Vec3 } from "./types";

it.each(["fastball", "slider", "changeup", "curveball"] as const)(
  "follows the same %s to the mitt on a take and a miss, swinging at the actual crossing",
  (pitchType) => {
    for (const kind of ["swinging-strike", "strikeout"] as const) {
      for (const pitchKey of [3, 17, 33, 51]) {
        const before = { ...game, pitchKey, strikes: kind === "strikeout" ? 2 : 0 };
        const play = event(before, game, { kind, swung: true, pitchType });
        const take = event(before, game, { kind: "called-strike", swung: false, pitchType });
        const { crossing } = sampleBattery(play, 0);
        expect(crossing).toBeLessThan(PITCH_CONTACT);
        const frame = sampleBroadcastPlay(play, crossing);
        const path = hittingPlan(play);
        expect(frame.players.find((a) => a.role === "batter")).toMatchObject({
          motion: "miss",
          motionProgress: 0.54,
          hands: { hitting: path },
        });
        for (const [i, x] of frame.ball.entries()) expect(x).toBeCloseTo(path.location[i], 7);
        for (const p of [RELEASE, 0.29, crossing, PITCH_CONTACT])
          expect(sampleBall(take, p)).toEqual(sampleBall(play, p));
        const receipt = sampleBroadcastPlay(play, PITCH_CONTACT);
        expect(receipt.players.find((a) => a.role === "catcher")?.hands).toMatchObject({
          holding: "glove",
          glove: receipt.ball,
        });
        expect(frame.players.some((a) => a.hands?.holding)).toBe(false);
      }
    }
  },
);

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
