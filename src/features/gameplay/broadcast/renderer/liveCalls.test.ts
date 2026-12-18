import { expect, it } from "vitest";

import { ATTEMPT } from "../model/actionClock";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { LiveCalls } from "./liveCalls";

it.each([2, 3] as const)(
  "calls the break for %d only after the runner moves, identically safe and caught",
  (targetBase) => {
    const before: typeof game = {
      ...game,
      baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
      baseRunnerIds: targetBase === 2 ? ["a1", null, null] : [null, "a1", null],
    };
    for (const kind of ["steal", "caught-stealing"] as const) {
      const play = event(before, game, { kind, targetBase });
      const calls = new LiveCalls();
      const at = (p: number) => calls.observe(sampleBroadcastPlay(play, p), p, play, 6500);
      expect(at(ATTEMPT.break)).toBeUndefined();
      expect(
        calls.observe({ ...sampleBroadcastPlay(play, 0.21), players: [] }, 0.21, play, 6500),
      ).toBeUndefined();
      expect(at(0.21)).toBe(targetBase === 2 ? "runnerGoes" : "triesThird");
      expect(at(0.24)).toBeUndefined();
      expect(
        new LiveCalls().observe(sampleBroadcastPlay(play, 0.65), 0.65, play, 6500),
      ).toBeUndefined();
    }
  },
);

it("calls a visible grounder and the runner coming home in order, with no early result", () => {
  const before: typeof game = {
    ...game,
    inning: 9,
    atBat: 1,
    outs: 2,
    score: [2, 2],
    baseLayout: [1, 1, 0],
    baseRunnerIds: ["h2", "h1", null],
  };
  const play = event(
    before,
    {
      ...before,
      score: [2, 3],
      gameOver: true,
      baseLayout: [1, 1, 0],
      baseRunnerIds: ["h0", "h2", null],
    },
    { kind: "single", contact: "ground" },
  );
  const calls = new LiveCalls();
  const heard = [];
  const muted = [];
  for (let i = 1; i <= 1000; i++) {
    const p = i / 1000;
    const frame = sampleBroadcastPlay(play, p);
    const cue = calls.observe(frame, p, play, 6500);
    if (cue) {
      heard.push(cue);
      if (cue === "through") expect(Math.hypot(frame.ball[0], frame.ball[2])).toBeGreaterThan(39);
      else {
        expect(p).toBeLessThan(0.86);
        expect(
          frame.players.some(
            (a) =>
              a.role === "runner" && a.position[0] > 5 && a.position[0] < 16 && a.motion === "run",
          ),
        ).toBe(true);
      }
    }
    const noRunner = new LiveCalls().observe({ ...frame, players: [] }, p, play, 6500);
    if (noRunner === "comingHome") muted.push(i);
  }
  expect(heard).toEqual(["through", "comingHome"]);
  expect(muted).toEqual([]);
});

it("calls the tag only after a secured fly and an actual break from third", () => {
  const before: typeof game = {
    ...game,
    inning: 8,
    atBat: 1,
    outs: 1,
    score: [2, 1],
    baseLayout: [0, 0, 1],
    baseRunnerIds: [null, null, "Hunt"],
  };
  const fly = { kind: "flyout", contact: "deep" } as const;
  const advancing = event(
    before,
    { ...before, score: [2, 2], outs: 2, baseLayout: [0, 0, 0], baseRunnerIds: [null, null, null] },
    fly,
  );
  const held = event(before, { ...before, outs: 2 }, fly);
  for (const play of [advancing, held]) {
    const calls = new LiveCalls();
    const heard: number[] = [];
    for (let i = 35; i <= 98; i++) {
      const p = i / 100;
      const frame = sampleBroadcastPlay(play, p);
      if (calls.observe(frame, p, play, 6500) !== "tagUp") continue;
      heard.push(p);
      const runner = frame.players.find((player) => player.id === "Hunt")!;
      expect(p).toBeGreaterThan(0.67);
      expect(runner.motion).toBe("run");
      expect(runner.position[0]).toBeLessThan(18);
      const loose = {
        ...frame,
        players: frame.players.map((player) => ({ ...player, hands: undefined })),
      };
      expect(new LiveCalls().observe(loose, p, play, 6500)).not.toBe("tagUp");
      expect(new LiveCalls().observe(frame, p, play, 700)).not.toBe("tagUp");
    }
    expect(heard).toHaveLength(play === advancing ? 1 : 0);
  }
});
