import { expect, it } from "vitest";

import { assignments } from "./coverage";
import { BASES, distanceXZ, headingTo } from "./field";
import { sampleBroadcastPlay } from "./movement";
import { runnerDestinations, runnerPose } from "./running";
import { event, game } from "./transitionFixtures.testHelpers";

it("runs around the second baseman without changing the force or the relay on pitch 104", () => {
  const play = event(
    { ...game, baseLayout: [1, 0, 0], baseRunnerIds: ["forced", null, null] },
    { ...game, pitchKey: 104, outs: 2 },
    { kind: "double-play", contact: "ground", forceBase: 2 },
  );
  play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
  const [collector, pivot, first] = assignments(play);
  expect(collector.player.slot).toBe("2B");
  Object.assign(collector.player, { id: "p_fix_away_3", number: 27, handedness: "R" });
  const runner = play.before.players.find((player) => player.role === "runner")!;
  const destinations = runnerDestinations(play);
  const heading = headingTo(BASES[1], BASES[2]);
  let lastHeading = heading;
  for (let i = 550; i < 1000; i += 2) {
    const p = i / 1000;
    const frame = sampleBroadcastPlay(play, p);
    const fielder = frame.players.find((f) => f.id === collector.player.id)!;
    const actual = frame.players.find((f) => f.id === runner.id)!;
    const direct = runnerPose(play, runner, p, destinations);
    const dx = actual.position[0] - direct.position[0];
    const dz = actual.position[2] - direct.position[2];
    expect(distanceXZ(actual.position, fielder.position)).toBeGreaterThan(1);
    expect(Math.abs(actual.heading - lastHeading)).toBeLessThan(0.02);
    expect(dx * Math.sin(heading) + dz * Math.cos(heading)).toBeCloseTo(0, 8);
    expect(actual.motionProgress).toBe(direct.motionProgress);
    if (p <= 0.61 || p >= 0.91) expect(actual.position).toEqual(direct.position);
    lastHeading = actual.heading;
  }
  for (const a of [pivot, first]) {
    const frame = sampleBroadcastPlay(play, a.catchAt);
    expect(frame.players.find((f) => f.id === a.player.id)?.hands?.holding).toBe("glove");
    expect(frame.ball).toEqual(a.pocket);
  }
});
