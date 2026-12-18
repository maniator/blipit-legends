import { expect, it } from "vitest";

import { BASES, distanceXZ } from "./field";
import { sampleBroadcastIdle, sampleBroadcastPlay, sampleFieldTransition } from "./index";
import { depart } from "./plateExchange";
import { dugout, dugoutAisle } from "./sideline";
import { event, game, sequence } from "./transitionFixtures.testHelpers";
import type { AnimatedPlayer, BroadcastFrame } from "./types";

const actor = (frame: BroadcastFrame, id: string) => frame.players.find((p) => p.id === id)!;
const turn = (a: AnimatedPlayer, b: AnimatedPlayer) => {
  const delta = b.heading - a.heading;
  return Math.abs(Math.atan2(Math.sin(delta), Math.cos(delta)));
};
function largestTurn(frames: AnimatedPlayer[]) {
  let peak = 0;
  for (let i = 1; i < frames.length; i++) peak = Math.max(peak, turn(frames[i - 1], frames[i]));
  return peak;
}

it.each([0, 1] as const)("follows a retired hitter through both gates of dugout %i", (team) => {
  const exchange = sequence(game, { ...game, batterIndex: [1, 0] });
  const batter = actor(sampleBroadcastPlay(exchange.play!, 0.99), "a0");
  for (const far of [true, false]) {
    const player = { ...batter, team, position: far ? BASES[1] : BASES[0] };
    const frames = Array.from({ length: 1200 }, (_, i) =>
      depart(player, i / 1200, 30, exchange),
    ).filter((p): p is AnimatedPlayer => !!p);
    const gate = dugout(team, far);
    const last = frames.at(-1)!;
    expect(frames.some((p) => distanceXZ(gate, p.position) < 0.04)).toBe(true);
    expect(distanceXZ(last.position, dugoutAisle(team, far, 1))).toBeLessThan(0.08);
    expect(last.motion).toBe("walk");
    expect(last.position[1]).toBeCloseTo(0.095);
    expect(largestTurn(frames.slice(-40))).toBeLessThan(0.15);
  }
});

it.each(["L", "R"] as const)(
  "eases a %s hitter's strikeout and the next batter's practice-to-walk turn",
  (side) => {
    const before = { ...game, handednessByTeam: [{ a0: side, a1: side }, {}] } as typeof game;
    const exchange = sequence(before, { ...before, batterIndex: [1, 0] });
    const play = (p: number) => actor(sampleBroadcastPlay(exchange.play!, p), "a0");
    const exit = Array.from({ length: 90 }, (_, i) => play(0.55 + i * 0.005));
    const into = Array.from({ length: 200 }, (_, i) =>
      actor(sampleFieldTransition(exchange, i / 200), "a1"),
    );
    expect(largestTurn(exit)).toBeLessThan(0.25);
    expect(largestTurn(into)).toBeLessThan(0.32);
    for (const path of [exit, into]) {
      const release = path
        .slice(
          0,
          path.findIndex((p) => p.motion === "walk"),
        )
        .filter((p) => p.motion === "settle");
      expect(release.length).toBeGreaterThan(10);
      expect(release[0].motionProgress).toBeGreaterThan(0.9);
      expect(release.at(-1)!.motionProgress).toBeLessThan(0.1);
    }
    expect(turn(exit.at(-1)!, actor(sampleFieldTransition(exchange, 0.001), "a0"))).toBeLessThan(
      0.03,
    );
  },
);

it.each(["walk", "single", "double", "triple"] as const)(
  "collects the final step of a %s and turns on the earned base",
  (kind) => {
    const base = kind === "double" ? 2 : kind === "triple" ? 3 : 1;
    const after: typeof game = {
      ...game,
      batterIndex: [1, 0],
      baseLayout: [0, 0, 0],
      baseRunnerIds: [null, null, null],
    };
    after.baseLayout[base - 1] = 1;
    after.baseRunnerIds[base - 1] = "a0";
    const exchange = sequence(
      game,
      after,
      kind === "walk" ? { kind, intentional: false } : { kind, contact: "line" },
    );
    const play = (p: number) => actor(sampleBroadcastPlay(exchange.play!, p), "a0");
    const path = Array.from({ length: 41 }, (_, i) =>
      actor(sampleFieldTransition(exchange, i / 250), "a0"),
    );
    expect(play(0.98).position).toEqual(BASES[base]);
    expect(play(0.99).strideWeight).toBe(0);
    expect(largestTurn(path)).toBeLessThan(0.25);
    expect(path.every((p) => distanceXZ(p.position, BASES[base]) < 0.0001)).toBe(true);
    expect(path.at(-1)!.heading).toBeCloseTo(
      actor(sampleBroadcastIdle(exchange.snapshot), "a0").heading,
    );
  },
);

it("lets the batter run through first and clear the defender before the half-inning turn", () => {
  const change = sequence(
    { ...game, atBat: 0, outs: 2, batterIndex: [2, 0] },
    { ...game, pitchKey: 12, atBat: 1, batterIndex: [3, 0] },
    { kind: "groundout", contact: "ground", forceBase: 1 },
  );
  const gap = (f: BroadcastFrame) =>
    distanceXZ(actor(f, "a2").position, f.players.find((p) => p.slot === "1B")!.position);
  const crosses = Array.from({ length: 80 }, (_, i) =>
    gap(sampleBroadcastPlay(change.play!, 0.92 + i * 0.001)),
  );
  const departures = Array.from({ length: 100 }, (_, i) =>
    sampleFieldTransition(change, i * 0.002),
  );
  expect(Math.min(...departures.map(gap))).toBeGreaterThan(0.62);
  expect(Math.min(...crosses)).toBeGreaterThan(0.62);
  expect(largestTurn(departures.map((f) => actor(f, "a2")))).toBeLessThan(0.25);
});

it("passes the bat to a one-handed carry on a pinch substitution and turns into the box", () => {
  const play = event(
    game,
    { ...game, lineupOrder: [["pinch", "a1", "a2"], game.lineupOrder[1]] },
    {
      kind: "substitution",
      team: 0,
      substitution: "batter",
      playerOutId: "a0",
      playerInId: "pinch",
    },
  );
  const sample = (p: number) => sampleBroadcastPlay(play, p);
  const frames = Array.from({ length: 201 }, (_, i) => sample(i / 200));
  expect(actor(frames[8], "a0").motion).toBe("settle");
  expect(largestTurn(frames.map((f) => actor(f, "pinch")))).toBeLessThan(0.32);
});

it.each([1, 7])("staggered dugout routes remain clear and seekable in inning %i", (inning) => {
  const change = sequence(
    { ...game, inning, outs: 2, baseLayout: [1, 1, 1], baseRunnerIds: ["a6", "a7", "a8"] },
    { ...game, inning, atBat: 1, pitchKey: 12 },
    { kind: "groundout", contact: "ground", forceBase: 1 },
  );
  const before = sampleFieldTransition(change, 0.12);
  let closest = Infinity;
  for (let i = 1; i < 220; i++) {
    const players = sampleFieldTransition(change, i / 220).players;
    for (const [j, player] of players.entries()) {
      for (let k = 0; k < j; k++)
        closest = Math.min(closest, distanceXZ(player.position, players[k].position));
    }
  }
  expect(closest).toBeGreaterThan(0.52);
  expect(sampleFieldTransition(change, 0.12)).toEqual(before);
});
