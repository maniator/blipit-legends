import { expect, it } from "vitest";

import { distanceXZ, HOME } from "./field";
import { sampleBroadcastPlay, sampleFieldTransition } from "./index";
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
