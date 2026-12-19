import { expect, it } from "vitest";

import { ATTEMPT, attemptCatch, attemptPhase, attemptTime } from "./actionClock";
import { sampleBroadcastPlay } from "./movement";
import { slideStyle, stealContact } from "./stealContact";
import { event, game } from "./transitionFixtures.testHelpers";

it.each([2, 3] as const)(
  "takes the throw at base %s straight into the sweep without pausing",
  (targetBase) => {
    const state: typeof game = {
      ...game,
      baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
      baseRunnerIds: targetBase === 2 ? ["Hunt", null, null] : [null, "Hunt", null],
    };
    const receipt = attemptCatch(targetBase);
    const start = attemptTime("steal", receipt);
    const end = attemptTime("steal", ATTEMPT.tag);
    const secured = [];
    for (const kind of ["steal", "caught-stealing"] as const) {
      const play = event(state, state, { kind, targetBase });
      const cover = (time: number) =>
        sampleBroadcastPlay(play, attemptPhase(kind, time)).players.find(
          (p) => p.defense?.role === "cover",
        )!;
      const first = cover(start);
      secured.push(cover(attemptTime(kind, ATTEMPT.catch)).hands);
      expect(first.hands?.holding).toBe("glove");
      // The general first-step layer must leave the tagger's authored
      // squat intact or the glove floats above a low throw.
      expect(first.defense?.ready).toBeGreaterThan(1.5);
      expect(first.defense?.tagPlant?.weight).toBe(1);
      expect(cover(end).defense?.ready).toBe(0);
      const before = cover(start - 1).hands!.throwing!;
      const after = cover(start + 1).hands!.throwing!;
      expect(Math.hypot(...after.map((n, i) => n - before[i]))).toBeLessThan(0.01);
      let height = first.hands!.glove![1];
      for (let time = start + 60; time < end; time += 60) {
        const pose = cover(time);
        expect(pose.hands?.holding).toBe("glove");
        const next = pose.hands!.glove![1];
        expect(height - next, kind + " at " + time).toBeGreaterThan(0.009);
        height = next;
      }
      expect(cover(end).hands!.glove![1]).toBeCloseTo(stealContact(play).height, 7);
      expect(cover(start)).toEqual(first);
    }
    // A different ruling cannot be read from the initial receiving action.
    expect(secured[0]).toEqual(secured[1]);
  },
);

it("retains each runner's preferred slide per bag across replay, handedness and both rulings", () => {
  for (const targetBase of [2, 3] as const) {
    const seen = new Set<string>();
    for (const id of ["test", "Hunt", "Vega", "p_fix_home_9"]) {
      const state: typeof game = {
        ...game,
        baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
        baseRunnerIds: targetBase === 2 ? [id, null, null] : [null, id, null],
      };
      const style = slideStyle(id, targetBase);
      seen.add(style);
      for (const kind of ["steal", "caught-stealing"] as const) {
        const play = event(state, state, { kind, targetBase });
        expect(stealContact(play).style).toBe(style);
        const sample = () =>
          sampleBroadcastPlay(play, ATTEMPT.tag).players.find((p) => p.role === "runner")!;
        const tag = sample();
        expect(tag.hands?.slide).toMatchObject({
          style,
          hook: id === "Vega",
          onBag: kind === "steal",
        });
        sampleBroadcastPlay(play, 0.36);
        expect(sample()).toEqual(tag);
      }
    }
    expect(seen).toEqual(new Set(["headfirst", "feet-first"]));
  }
  expect(slideStyle("p_fix_home_9", 2)).not.toBe(slideStyle("p_fix_home_9", 3));
});
