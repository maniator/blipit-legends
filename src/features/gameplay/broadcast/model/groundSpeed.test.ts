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
