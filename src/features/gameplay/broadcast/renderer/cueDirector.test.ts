import type { BroadcastFrame, BroadcastPlay } from "@feat/gameplay/broadcast/model";
import { describe, expect, it } from "vitest";

import { CueDirector } from "./cueDirector";

const play = (
  kind: BroadcastPlay["kind"],
  eventKey: string = kind,
  atBat: 0 | 1 = 1,
): BroadcastPlay =>
  ({
    kind,
    eventKey,
    intentionalWalk: false,
    before: { atBat, score: [0, 0] },
    after: { score: [0, 0] },
  }) as BroadcastPlay;

describe("presentation cue direction", () => {
  it("plays contact and home-team celebration at their respective points only once", () => {
    const director = new CueDirector();
    const homeRun = play("home-run");
    expect(director.update({ play: homeRun, progress: 0.2, silent: false })).toBeUndefined();
    expect(director.update({ play: homeRun, progress: 0.4, silent: false })).toBe("bat");
    expect(director.update({ play: homeRun, progress: 0.5, silent: false })).toBeUndefined();
    expect(director.update({ play: homeRun, progress: 0.91, silent: false })).toBe("cheer");
    expect(director.update({ play: homeRun, progress: 0.95, silent: false })).toBeUndefined();
    expect(
      director.update({ play: play("home-run", "away-hr", 0), progress: 0.95, silent: false }),
    ).toBe("groan");
  });

  it("reacts to typed plays in favor of the home team", () => {
    const director = new CueDirector();
    expect(
      director.update({ play: play("flyout", "home-out"), progress: 0.91, silent: false }),
    ).toBe("groan");
    expect(
      director.update({ play: play("strikeout", "away-out", 0), progress: 0.91, silent: false }),
    ).toBe("applause");
    expect(
      director.update({ play: play("double", "away-hit", 0), progress: 0.91, silent: false }),
    ).toBe("gasp");
    expect(
      director.update({ play: play("steal", "home-steal"), progress: 0.91, silent: false }),
    ).toBe("applause");
  });

  it("emits footsteps and slides only when the corresponding actor is sampled", () => {
    const director = new CueDirector();
    const steal = play("steal");
    const run = { players: [{ motion: "run" }] } as BroadcastFrame;
    const slide = { players: [{ motion: "slide" }] } as BroadcastFrame;
    expect(director.update({ play: steal, progress: 0.2, silent: false })).toBeUndefined();
    expect(director.update({ play: steal, progress: 0.3, silent: false, frame: run })).toBe("run");
    expect(
      director.update({ play: steal, progress: 0.5, silent: false, frame: run }),
    ).toBeUndefined();
    expect(director.update({ play: steal, progress: 0.78, silent: false, frame: slide })).toBe(
      "slide",
    );
    expect(director.update({ play: steal, progress: 0.86, silent: false, frame: slide })).toBe(
      "glove",
    );
  });

  it("does not queue missed cues on rapid frames, pause, or reduced motion", () => {
    const director = new CueDirector();
    expect(director.update({ play: play("flyout"), progress: 0.8, silent: false })).toBe("glove");
    expect(director.update({ play: play("ball"), progress: 0.4, silent: true })).toBeUndefined();
    expect(director.update({ play: play("ball"), progress: 0.5, silent: false })).toBeUndefined();
    expect(director.update({ play: play("ball", "new"), progress: 0.4, silent: false })).toBe(
      "glove",
    );
    expect(
      director.update({ play: play("ball", "next"), progress: 1, silent: false }),
    ).toBeUndefined();
    expect(
      director.update({
        play: { ...play("walk"), intentionalWalk: true },
        progress: 0.8,
        silent: false,
      }),
    ).toBeUndefined();
  });
});
