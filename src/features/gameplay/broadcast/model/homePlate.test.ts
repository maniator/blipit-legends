import { expect, it } from "vitest";

import { distanceXZ, HOME } from "./field";
import { sampleBroadcastPlay, sampleFieldTransition } from "./index";
import { broadcastOutcomeProgress, broadcastRevealProgress } from "./play";
import { event, game, sequence } from "./transitionFixtures.testHelpers";

for (const atBat of [0, 1] as const) {
  const before = {
    ...game,
    atBat,
    lineupPositions: [
      game.lineupPositions[1],
      game.lineupPositions[1],
    ] as typeof game.lineupPositions,
  };
  const after = {
    ...before,
    batterIndex: [1, 1] as [number, number],
    score: [1 - atBat, atBat] as [number, number],
  };
  const transition = sequence(before, after, { kind: "home-run", contact: "deep" });
  const play = transition.play!;
  const fly = event(
    before,
    { ...after, score: [0, 0], outs: 1 },
    { kind: "flyout", contact: "deep" },
  );

  it(`has a single continuous celebration on side ${atBat}, including a direct replay seek`, () => {
    const player = play.before.players.find((p) => p.role === "batter")!;
    const read = (t: number) =>
      (t < 1
        ? sampleBroadcastPlay(play, t)
        : sampleFieldTransition(transition, t - 1)
      ).players.find((p) => p.id === player.id && p.team === player.team)!;
    const paused = read(1.064);
    let previous = 0;
    for (let i = 0; i < 180; i++) {
      const a = read(0.94 + i / 1000);
      expect(a.position).toEqual(HOME);
      expect(a.motion).toEqual("celebrate");
      expect(a.motionProgress).toBeGreaterThanOrEqual(previous);
      expect(a.motionProgress - previous).toBeLessThan(0.012);
      previous = a.motionProgress;
    }
    expect(previous).toBeGreaterThan(0.98);
    expect(read(1.064)).toEqual(paused);
  });

  it(`holds all four plate touches until the wall read and crew clearance on side ${atBat}`, () => {
    const loaded = event(
      { ...before, baseLayout: [1, 1, 1], baseRunnerIds: ["one", "two", "three"] },
      { ...after, score: atBat ? [0, 4] : [4, 0] },
      { kind: "home-run", contact: "deep" },
    );
    const wall = broadcastOutcomeProgress(loaded);
    const order: string[] = [];
    let separation = Infinity;
    for (let i = 580; i <= 950; i++) {
      const frame = sampleBroadcastPlay(loaded, i / 1000);
      const crew = frame.players.filter((p) => p.role === "catcher" || p.role === "umpire");
      const runners = frame.players.filter((p) => p.role === "runner" || p.role === "batter");
      for (const runner of runners) {
        if (distanceXZ(runner.position, HOME) < 0.08 && !order.includes(runner.id)) {
          expect(i / 1000).toBeGreaterThan(wall);
          for (const p of crew) expect(distanceXZ(p.position, HOME)).toBeGreaterThan(1.8);
          order.push(runner.id);
        }
        for (const other of [...runners, ...crew]) {
          if (other !== runner)
            separation = Math.min(separation, distanceXZ(other.position, runner.position));
        }
      }
    }
    expect(order).toEqual([
      "three",
      "two",
      "one",
      loaded.before.players.find((p) => p.role === "batter")!.id,
    ]);
    expect(separation).toBeGreaterThan(0.62);
  });

  it(`keeps side ${atBat}'s plate crew on the same read until the wall, then clears home`, () => {
    for (const role of ["umpire", "catcher"] as const) {
      const read = (t: number, current = play) =>
        sampleBroadcastPlay(current, t).players.find((p) => p.role === role)!;
      for (const t of [0.4, 0.55, 0.66]) {
        expect(read(t)).toEqual(read(t, fly));
        expect(read(t).motion).toBe("reset-stance");
      }
      const before = read(0.67);
      const end = read(0.992);
      expect(distanceXZ(end.position, before.position)).toBeGreaterThan(0.4);
      expect(distanceXZ(end.position, HOME)).toBeGreaterThan(1.8);
      expect(end.motion).toBe("reset-stance");
      expect(end.motionProgress).toBeGreaterThan(0.5);
      expect(read(0.68).motion).toBe("walk");
      const first = sampleFieldTransition(transition, 0.001).players.find((p) => p.role === role)!;
      expect(first.position).toEqual(end.position);
    }
  });
}

// r8sk73 #229, Kim scores from second on Alvarez's two-out single.
it("runs through the walk-off plate touch without stopping or revealing the win early", () => {
  const before = {
    ...game,
    inning: 9,
    atBat: 1,
    outs: 2,
    baseLayout: [1, 1, 0],
    baseRunnerIds: ["h6", "h5", null],
    score: [2, 2],
  } as typeof game;
  const play = event(
    before,
    {
      ...before,
      batterIndex: [0, 1],
      baseRunnerIds: ["h0", "h6", null],
      score: [2, 3],
      gameOver: true,
    },
    { kind: "single", contact: "line" },
  );
  const runner = (p: number) => sampleBroadcastPlay(play, p).players.find((a) => a.id === "h5")!;
  const touch = runner(0.98);
  const past = runner(0.999);
  const approach = runner(0.961);
  expect(play.walkOff).toBe(true);
  expect(broadcastRevealProgress(play)).toBe(1);
  expect(touch.position).toEqual(HOME);
  expect(past.motion).toBe("run");
  expect(past.runningHome).toBe(true);
  expect(past.heading).toBeCloseTo(approach.heading);
  expect(distanceXZ(HOME, past.position)).toBeCloseTo(distanceXZ(approach.position, HOME), 3);
  expect(past.position[0]).toBeLessThan(-0.8);
  expect(past.position[2]).toBeLessThan(-0.8);
  expect((past.motionProgress - touch.motionProgress + 1) % 1).toBeCloseTo(
    (touch.motionProgress - approach.motionProgress + 1) % 1,
    4,
  );
  expect(runner(0.999)).toEqual(past);
});
