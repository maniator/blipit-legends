import { expect, it } from "vitest";

import { ATTEMPT } from "./actionClock";
import { sampleBroadcastPlay } from "./movement";
import { slideStyle, stealContact } from "./stealContact";
import { event, game } from "./transitionFixtures.testHelpers";

it("retains each runner's preferred slide per bag across replay, handedness and both rulings", () => {
  for (const targetBase of [2, 3] as const) {
    const seen = new Set<string>();
    for (const id of ["test", "Hunt", "p_fix_home_9"]) {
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
        expect(tag.hands?.slide).toMatchObject({ style, onBag: kind === "steal" });
        sampleBroadcastPlay(play, 0.36);
        expect(sample()).toEqual(tag);
      }
    }
    expect(seen).toEqual(new Set(["headfirst", "feet-first"]));
  }
  expect(slideStyle("p_fix_home_9", 2)).not.toBe(slideStyle("p_fix_home_9", 3));
});
