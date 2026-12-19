import { expect, it } from "vitest";

import { PITCH_CONTACT } from "./battery";
import { assignments } from "./coverage";
import { BASES, distanceXZ } from "./field";
import { fieldPlayer } from "./fielding";
import { sampleBroadcastPlay } from "./movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "./play";
import { event, game } from "./transitionFixtures.testHelpers";
import type { BroadcastPlay } from "./types";

function track(play: BroadcastPlay) {
  const [a] = assignments(play);
  const time = (p: number) => broadcastElapsedAtProgress(6500, play, p);
  const phase = (ms: number) => broadcastProgressAtElapsed(6500, play, ms);
  const start = time(PITCH_CONTACT);
  const take = time(a.catchAt);
  const actor = (ms: number) => fieldPlayer(a, phase(ms), play);
  return { a, start, take, actor };
}

// Spray from the two recorded games. Replay identifiers only affect
// geometry. Exercise the real physical clock, including its kinks.
function fieldPlay(key: number, outcome: Parameters<typeof event>[2]) {
  const play = event(game, { ...game, pitchKey: key }, outcome);
  play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
  return play;
}

it.each([108, 212])("guards all three bags behind the relay on pitch %i", (key) => {
  const play = fieldPlay(
    key,
    key === 108 ? { kind: "double", contact: "line" } : { kind: "triple", contact: "deep" },
  );
  const [outfielder, cutoff] = assignments(play);
  const frame = sampleBroadcastPlay(play, outfielder.catchAt);
  const guards = frame.players.filter((p) => p.defense?.role === "cover");
  expect(guards).toHaveLength(3);
  for (const bag of BASES.slice(1, 4)) {
    const atBase = guards.filter((g) => distanceXZ(g.position, bag) < 2.1);
    expect(atBase).toHaveLength(1);
    expect(distanceXZ(atBase[0].position, bag)).toBeGreaterThan(1.2);
    expect(atBase[0].defense?.track).toEqual(frame.ball);
    expect(atBase[0].hands?.holding).toBeUndefined();
  }
  expect(frame.players.find((p) => p.id === cutoff.player.id)?.defense?.role).toBe("cutoff");
  expect(frame.players.filter((p) => p.hands?.holding).map((p) => p.id)).toEqual([
    outfielder.player.id,
  ]);
  const paths = frame.players
    .filter((p) => p.defense?.role === "backup" && p.position[2] > 50)
    .map((p) => distanceXZ(p.position, play.before.players.find((x) => x.id === p.id)!.position))
    .sort((a, b) => a - b);
  expect(paths).toHaveLength(2);
  expect(paths[0]).toBeGreaterThan(2);
  expect(paths[1]).toBeGreaterThan(paths[0] * 1.35);
});

it("holds the loaded split step through the read and carries a final stride into a carom pickup", () => {
  const play = fieldPlay(212, { kind: "triple", contact: "deep" });
  const { a, start, take, actor } = track(play);
  expect(a.run?.carom).toBeDefined();
  const at = (p: number) => sampleBroadcastPlay(play, p).players.find((f) => f.id === a.player.id)!;
  expect(at(PITCH_CONTACT).defense?.ready).toBe(1);
  expect(actor(start + 90).position).toEqual(a.player.position);
  expect(distanceXZ(actor(start + 280).position, a.player.position)).toBeGreaterThan(0.001);
  const scoop = actor(take - 350);
  expect(scoop.defense?.approach?.blend).toBeGreaterThan(0);
  expect(distanceXZ(scoop.position, actor(take).position)).toBeGreaterThan(0.09);
  expect(actor(take - 1).hands?.holding).toBeUndefined();
  expect(fieldPlayer(a, a.catchAt, play).hands?.holding).toBe("glove");
  expect(actor(take - 350)).toEqual(scoop);
});

it.each([
  [16, "line", "dive"],
  [20, "deep", "catch"],
] as const)("keeps direction, speed and gait continuous on pitch %i", (key, contact, motion) => {
  const play = fieldPlay(key, { kind: "flyout", contact });
  const { a, start, take, actor } = track(play);
  expect(a.motion).toBe(motion);
  const pos = actor(take).position;
  const before = actor(take - 10).position;
  const after = actor(take + 10).position;
  const jump =
    Math.hypot(after[0] - 2 * pos[0] + before[0], after[2] - 2 * pos[2] + before[2]) * 100;
  expect(jump).toBeLessThan(0.22);
  let last = actor(start),
    meters = 0,
    stride = 0;
  for (let t = start + 10; t < take; t += 10) {
    const frame = actor(t);
    if (frame.motion !== "run") break;
    meters += distanceXZ(last.position, frame.position);
    stride += (1 + frame.motionProgress - last.motionProgress) % 1;
    last = frame;
  }
  expect(meters).toBeGreaterThan(4);
  expect(Math.abs(stride * 9.15 - meters)).toBeLessThan(0.004);
});
