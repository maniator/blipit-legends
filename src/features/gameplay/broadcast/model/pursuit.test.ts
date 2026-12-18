import { expect, it } from "vitest";

import { PITCH_CONTACT } from "./battery";
import { assignments } from "./coverage";
import { BASES, distanceXZ } from "./field";
import { sampleBroadcastPlay } from "./movement";
import { broadcastElapsedAtProgress } from "./play";
import { event, game } from "./transitionFixtures.testHelpers";
import type { BroadcastPlay } from "./types";

it("waits for contact, curves into the catch, and moves through it", () => {
  const play = event(game, { ...game, pitchKey: 65 }, { kind: "flyout", contact: "deep" });
  const [assignment] = assignments(play);
  const track = (p: number) =>
    sampleBroadcastPlay(play, p).players.find((a) => a.id === assignment.player.id)!;
  const start = track(PITCH_CONTACT);
  expect(track(PITCH_CONTACT + 0.006).position).toEqual(start.position);
  const middle = track(0.52);
  expect(middle.motion).toBe("run");
  expect(middle.defense?.track).toEqual(sampleBroadcastPlay(play, 0.52).ball);
  expect(middle.hands?.holding).toBeUndefined();
  const end = track(0.67);
  expect(end.hands?.holding).toBe("glove");
  const [x, , z] = start.position;
  const cross =
    (middle.position[0] - x) * (end.position[2] - z) -
    (middle.position[2] - z) * (end.position[0] - x);
  expect(Math.abs(cross) / distanceXZ(start.position, end.position)).toBeGreaterThan(0.7);
  expect(distanceXZ(end.position, track(0.73).position)).toBeGreaterThan(0.12);
});

it("lines up the cutoff and backs up a gap play without adding a catch", () => {
  const play = event(game, game, { kind: "triple", contact: "deep" });
  const frame = sampleBroadcastPlay(play, 0.71);
  const offBall = frame.players.filter(
    (p) => p.defense?.role === "cutoff" || p.defense?.role === "backup",
  );
  expect(new Set(offBall.map((p) => p.defense!.role))).toEqual(new Set(["backup", "cutoff"]));
  for (const defender of offBall) {
    const start = play.before.players.find((p) => p.id === defender.id)!;
    expect(distanceXZ(start.position, defender.position)).toBeGreaterThan(1);
    expect(defender.hands?.holding).toBeUndefined();
    expect(defender.defense?.track).toEqual(frame.ball);
  }
  expect(sampleBroadcastPlay(play, 0.71)).toEqual(frame);
});

it("shows a reach at the fence without possession on an uncaught drive", () => {
  const play = event(game, game, { kind: "home-run", contact: "deep" });
  let reaches = 0;
  for (let pitchKey = 1; pitchKey <= 96; pitchKey++) {
    const run = { ...play, after: { ...play.after, pitchKey } };
    const { players, ball } = sampleBroadcastPlay(run, 0.67);
    const pursuer = players.find((p) => p.defense?.role === "pursuit")!;
    expect(pursuer).toBeDefined();
    // Only the leap pose raises the body. A high drive must never pull
    // the actor's root off the ground on the way to the track.
    for (const p of [0.47, 0.64, 0.67, 0.684, 0.7]) {
      const runner = sampleBroadcastPlay(run, p).players.find((a) => a.id === pursuer.id)!;
      expect(runner.position[1]).toBe(0);
    }
    expect(players.some((p) => p.hands?.holding)).toBe(false);
    if (pursuer.motion === "jump") {
      reaches++;
      expect(distanceXZ(pursuer.position, ball)).toBeLessThan(2.4);
      expect(pursuer.hands!.glove![1]).toBeLessThan(ball[1]);
    }
  }
  expect(reaches).toBeGreaterThan(0);
  expect(reaches).toBeLessThan(40);
});

it("carries a barehand pickup through the transfer and stretches to first", () => {
  const play = event(game, game, {
    kind: "groundout",
    contact: "ground",
    forceBase: 1,
    bunt: true,
  });
  const [collector, cover] = assignments(play);
  for (const p of [0.69, 0.7, 0.73, 0.745]) {
    const frame = sampleBroadcastPlay(play, p);
    const player = frame.players.find((a) => a.id === collector.player.id)!;
    expect(player.hands?.holding).toBe("throwing");
    expect(frame.ball).toEqual(player.hands?.throwing);
  }
  const frame = sampleBroadcastPlay(play, cover.catchAt);
  const receiver = frame.players.find((p) => p.id === cover.player.id)!;
  expect(frame.ball).toEqual(receiver.hands?.glove);
  expect(receiver.defense?.bag).toEqual(BASES[1]);
  expect(receiver.defense?.stretch).toBe(1);
  expect(distanceXZ(receiver.position, BASES[1])).toBeLessThan(0.4);
  expect(distanceXZ(frame.ball, BASES[1])).toBeGreaterThan(1.1);
  expect(distanceXZ(frame.ball, BASES[1])).toBeLessThan(1.25);
});

it.each([
  [8, "groundout", 1, "1B", "P"],
  [53, "double-play", 2, "1B", "P"],
  [43, "double-play", 2, "2B", "SS"],
  [74, "fielder-choice", 2, "2B", "SS"],
  [67, "single", undefined, "SS", "3B"],
] as const)("leaves separate lanes on pitch %i (%s)", (pitchKey, kind, forceBase, first, next) => {
  const play = event(
    { ...game, defensiveShift: kind !== "single", handednessByTeam: [{ a0: "R" }, {}] },
    { ...game, pitchKey },
    { kind, forceBase, contact: kind === "single" ? "line" : "ground" },
  );
  let gap = Infinity;
  for (let i = 36; i <= 95; i++) {
    const { players } = sampleBroadcastPlay(play, i / 100);
    const point = (slot: string) => players.find((player) => player.slot === slot)!.position;
    gap = Math.min(gap, distanceXZ(point(first), point(next)));
  }
  expect(gap).toBeGreaterThan(0.85);
});

it("keeps reads, accelerations, routes and brakes in range for all participating fielders", () => {
  const plays: BroadcastPlay[] = [
    event(game, game, { kind: "home-run", contact: "deep" }),
    event(game, game, { kind: "flyout", contact: "line" }),
    event(game, game, { kind: "double", contact: "line" }),
    event(game, game, { kind: "triple", contact: "deep" }),
    event(game, game, { kind: "single", contact: "ground" }),
    event(game, game, { kind: "groundout", contact: "ground", forceBase: 1 }),
  ];
  for (const play of plays) {
    const seconds = (p: number) => broadcastElapsedAtProgress(6500, play, p) / 1000;
    let previous = sampleBroadcastPlay(play, PITCH_CONTACT);
    let peak = 0;
    for (let i = 73; i < 200; i++) {
      const frame = sampleBroadcastPlay(play, i / 200);
      const dt = seconds(i / 200) - seconds((i - 1) / 200);
      for (const player of frame.players) {
        if (!player.defense) continue;
        const from = previous.players.find((a) => a.id === player.id)!;
        peak = Math.max(peak, distanceXZ(from.position, player.position) / dt);
      }
      previous = frame;
    }
    expect(peak, play.kind).toBeLessThan(9.6);
  }
});
