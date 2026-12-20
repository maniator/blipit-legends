import { expect, it } from "vitest";

import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { FLIGHT_END } from "./actionClock";
import { assignments } from "./coverage";
import { distanceXZ } from "./field";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { sampleBall } from "./trajectory";
import { event, game } from "./transitionFixtures.testHelpers";
import type { Vec3 } from "./types";

it.each([
  { kind: "single", contact: "ground" },
  { kind: "single", contact: "line" },
  { kind: "single", contact: "ground", bunt: true },
  { kind: "groundout", contact: "ground", forceBase: 1 },
  { kind: "groundout", contact: "ground", forceBase: 1, bunt: true },
  { kind: "double-play", contact: "ground", forceBase: 2 },
  { kind: "fielder-choice", contact: "ground", forceBase: 3 },
] as const)("loses speed through the final turf contact on %o", (outcome) => {
  // Measure equal milliseconds on each side. A phase step is not always
  // the same duration, particularly on a throw across the diamond.
  const play = event(game, game, outcome);
  for (const pitchKey of [12, 69, 103, 154, 164, 207, 222, 254]) {
    play.after.pitchKey = pitchKey;
    play.before.teams =
      pitchKey === 154 ? ["ct_fixture_away_00", "ct_fixture_home_00"] : ["LAK", "RIV"];
    const ms = broadcastElapsedAtProgress(pace, play, FLIGHT_END);
    const at = (offset: number) =>
      sampleBall(play, broadcastProgressAtElapsed(pace, play, ms + offset));
    const before = at(-1),
      turf = sampleBall(play, FLIGHT_END),
      after = at(1);
    const distance = (x: Vec3) => Math.hypot(distanceXZ(turf, x), x[1] - turf[1]);
    expect(distanceXZ(turf, after)).toBeLessThan(distanceXZ(turf, before));
    expect(distance(after)).toBeLessThan(distance(before));
    expect(turf[1]).toBeCloseTo(0.045);
    const [fielder] = assignments(play);
    expect(sampleBall(play, fielder.catchAt)).toEqual(fielder.pocket);
  }
});

it.each([
  { key: 185, kind: "triple", contact: "line", pitchType: "slider" },
  { key: 212, kind: "triple", contact: "deep", pitchType: "fastball" },
  { key: 20, kind: "double", contact: "line", pitchType: "fastball" },
  { key: 68, kind: "single", contact: "line", pitchType: "fastball" },
  { key: 51, kind: "single", contact: "ground", pitchType: "fastball" },
  { key: 51, kind: "single", contact: "ground", pitchType: "fastball", bunt: true },
] as const)("slows through the curved pickup on %o", ({ key, ...outcome }) => {
  const play = event(game, { ...game, pitchKey: key }, outcome);
  play.before.teams =
    key === 185
      ? ["ct_test_28", "ct_test_14"]
      : key === 212
        ? ["ct_fixture_away_00", "ct_fixture_home_00"]
        : ["LAK", "RIV"];
  const [fielder] = assignments(play);
  if (key === 185 || key === 212 || key === 20) expect(fielder.run?.carom).toBeDefined();
  const take = broadcastElapsedAtProgress(pace, play, fielder.catchAt);
  const at = (ms: number) => sampleBall(play, broadcastProgressAtElapsed(pace, play, take + ms));
  // The flat approach and the lift must share a velocity. Look through
  // the whole turn, including its entry and the final millisecond.
  let last = at(-180);
  expect(last[1]).toBeCloseTo(0.045, 6);
  let speed = Infinity;
  let vertical = 0;
  for (let ms = -179; ms <= 0; ms++) {
    const point = at(ms);
    const rise = 1000 * (point[1] - last[1]);
    const step = Math.hypot(1000 * distanceXZ(last, point), rise);
    expect(step).toBeLessThanOrEqual(speed + 1e-8);
    // A sudden turn at constant speed would still snap upward. The
    // previous ramp added 1.45 m/s vertically in a single step.
    expect(Math.abs(rise - vertical)).toBeLessThan(0.05);
    expect(rise).toBeGreaterThanOrEqual(0);
    expect(distanceXZ(point, fielder.pocket)).toBeLessThan(distanceXZ(last, fielder.pocket));
    last = point;
    speed = step;
    vertical = rise;
  }
  expect(last).toEqual(fielder.pocket);
});
