import { expect, it } from "vitest";

import { ATTEMPT } from "../model/actionClock";
import { liveScore } from "../model/graphics";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { CueDirector } from "./cueDirector";
import { PlaybackClock } from "./playback";
import { revealProgress } from "./replay";

// Existing manager prompts end with two outs. The renderer must still
// handle this structured outcome from a direct command or saved event.
it.each([2, 3] as const)("calls a third-out tag at %d before changing sides", (targetBase) => {
  const second = targetBase === 2;
  const before: typeof game = {
    ...game,
    outs: 2,
    baseLayout: second ? [1, 0, 1] : [1, 1, 0],
    baseRunnerIds: second ? ["a1", null, "a2"] : ["a2", "a1", null],
  };
  const play = event(before, { ...game, atBat: 1 }, { kind: "caught-stealing", targetBase });
  const clock = new PlaybackClock();
  clock.update({ play, snapshot: play.after, speed: 6500, paused: false });
  const cues = new CueDirector();
  const cue = (progress: number) => cues.update({ play, progress, silent: false });
  expect(revealProgress(play)).toBe(1);
  clock.progress = ATTEMPT.tag - 0.001;
  expect(clock.takeVisibleResult()).toBeUndefined();
  expect(cue(clock.progress)).toBe("glove");
  clock.progress = ATTEMPT.tag;
  expect(clock.takeVisibleResult()).toBe(play.eventKey);
  expect(clock.takeOutcome(1)).toBeUndefined();
  expect(cue(clock.progress)).toBe("applause");
  expect(cue(ATTEMPT.tag + 0.026)).toBe("out");
  expect(cue(0.99)).toBeUndefined();
  expect(cue(0.8)).toBeUndefined();
  expect(cue(0.98)).toBeUndefined();
  expect(clock.takeVisibleResult()).toBeUndefined();
  const live = liveScore(play);
  expect(live.outs).toBe(3);
  expect(live.atBat).toBe(before.atBat);
  expect(live.players.some((p) => p.role === "runner")).toBe(false);
  expect(live.liveResult).toMatchObject({
    label: "Third out",
    title: second ? "Caught stealing 2nd" : "Caught stealing 3rd",
    detail: play.before.players.find((p) => p.id === "a1")!.name,
  });
  clock.finish();
  expect(clock.takeOutcome(1)).toBe(play.eventKey);
  expect(clock.takeOutcome(1)).toBeUndefined();
  expect(new CueDirector().update({ play, progress: 1, silent: true })).toBeUndefined();
});
