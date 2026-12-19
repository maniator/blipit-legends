import { expect, it } from "vitest";

import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { PITCH_CONTACT } from "./battery";
import { assignments } from "./coverage";
import { distanceXZ, headingTo } from "./field";
import { fieldPlayer } from "./fielding";
import { setInBox } from "./plateExchange";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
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

it("brakes and opens toward home or the wall carom through a double pickup without snapping around", () => {
  const baseline = event(game, game, { kind: "double", contact: "line" });
  const pace = BROADCAST_REALISTIC_PACE_MS;
  for (let pitchKey = 1; pitchKey <= 36; pitchKey++) {
    const play = { ...baseline, after: { ...baseline.after, pitchKey } };
    const [a] = assignments(play);
    const start = broadcastElapsedAtProgress(pace, play, PITCH_CONTACT);
    const take = broadcastElapsedAtProgress(pace, play, a.catchAt);
    const at = (ms: number) => fieldPlayer(a, broadcastProgressAtElapsed(pace, play, ms), play);
    const pickup = fieldPlayer(a, a.catchAt, play);
    // The roll changes the playback clock. Follow the actual stride
    // through its blend into the scoop, up to the last frame before possession.
    const stride = (f: ReturnType<typeof at>) =>
      f.motion === "run" ? f.motionProgress : f.defense!.approach!.stride;
    let previous = at(start),
      metres = 0,
      cycles = 0,
      maxTurn = 0;
    for (let ms = start + 1000 / 60; ms < take; ms += 1000 / 60) {
      const frame = at(ms);
      const yaw = frame.heading - previous.heading;
      maxTurn = Math.max(maxTurn, Math.abs(Math.atan2(Math.sin(yaw), Math.cos(yaw))));
      metres += distanceXZ(previous.position, frame.position);
      cycles += (1 + stride(frame) - stride(previous)) % 1;
      previous = frame;
    }
    expect(maxTurn).toBeLessThan(0.1);
    expect(Math.abs(cycles * 9.15 - metres)).toBeLessThan(0.004);
    const run = at(take - 700);
    const scoop = at(take - 400);
    const last = at(take - 50);
    expect(run.motion).toBe("run");
    expect(scoop.motion).toBe("field");
    expect(scoop.defense?.approach?.blend).toBeGreaterThan(0);
    expect(scoop.defense?.approach?.weight).toBeLessThan(run.strideWeight!);
    expect(distanceXZ(scoop.position, pickup.position)).toBeGreaterThan(0.1);
    expect(last.defense?.approach?.weight).toBeLessThan(0.15);
    expect(last.defense?.approach?.blend).toBe(0);
    expect(distanceXZ(last.position, pickup.position)).toBeLessThan(0.02);
    expect(Math.cos(pickup.heading - headingTo(a.pocket, a.source))).toBeGreaterThan(0.999);
    expect(previous.hands?.holding).toBeUndefined();
    expect(pickup.hands?.holding).toBe("glove");
    expect(pickup.hands?.glove).toEqual(a.pocket);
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
