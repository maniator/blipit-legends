import type { BroadcastFrame, BroadcastPlay } from "@feat/gameplay/broadcast/model";
import {
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
  createBroadcastSnapshot,
  hitsBackstop,
  PITCH_CONTACT,
  RETURN_CATCH,
} from "@feat/gameplay/broadcast/model";
import { sampleBroadcastPlay } from "@feat/gameplay/broadcast/model/movement";
import { event, game } from "@feat/gameplay/broadcast/model/transitionFixtures.testHelpers";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { describe, expect, it } from "vitest";

import { CueDirector } from "./cueDirector";

const snapshot = createBroadcastSnapshot(createFreshGameState(["Away", "Home"]));

const play = (
  kind: BroadcastPlay["kind"],
  eventKey: string = kind,
  atBat: 0 | 1 = 1,
): BroadcastPlay =>
  ({
    kind,
    eventKey,
    intentionalWalk: false,
    before: { ...snapshot, atBat, pitchKey: 4, score: [0, 0] },
    after: { ...snapshot, score: [0, 0], pitchKey: 5 },
    forceBase: kind === "double-play" ? 2 : undefined,
    stealBase: kind === "steal" || kind === "caught-stealing" ? 2 : undefined,
  }) as BroadcastPlay;

describe("presentation cue direction", () => {
  it.each(["flyout", "single"] as const)(
    "builds once on the last strides home after a %s and holds the cheer for the ruling",
    (kind) => {
      const tag = kind === "flyout";
      const before: typeof game = {
        ...game,
        inning: tag ? 8 : 9,
        atBat: 1,
        outs: tag ? 1 : 2,
        score: [2, tag ? 1 : 2],
        baseLayout: tag ? [0, 0, 1] : [1, 1, 0],
        baseRunnerIds: tag ? [null, null, "h1"] : ["h2", "h1", null],
      };
      const attempt = event(
        before,
        {
          ...before,
          score: [2, tag ? 2 : 3],
          outs: 2,
          gameOver: !tag,
          baseLayout: tag ? [0, 0, 0] : [1, 1, 0],
          baseRunnerIds: tag ? [null, null, null] : ["h0", "h2", null],
        },
        { kind, contact: tag ? "fly" : "ground" },
      );
      for (const fps of [15, 60]) {
        const director = new CueDirector();
        const duration = broadcastPlayDuration(6500, attempt);
        const swells = [];
        for (let i = 1; (i * 1000) / fps < duration; i++) {
          const ms = (i * 1000) / fps;
          const progress = broadcastProgressAtElapsed(6500, attempt, ms);
          const frame = sampleBroadcastPlay(attempt, progress);
          const cue = director.update({ play: attempt, progress, frame, silent: false });
          if (cue === "anticipation") swells.push(duration - ms);
          expect(cue).not.toBe("cheer");
        }
        expect(swells).toHaveLength(1);
        // The neutral recording crests after 1.3 s and tails off at 2 s.
        expect(swells[0]).toBeGreaterThan(1100);
        expect(swells[0]).toBeLessThan(1600);
        expect(director.update({ play: attempt, progress: 1, silent: false })).toBe("cheer");
      }
    },
  );

  it("follows the visible approach equally with or without a run on the final ledger", () => {
    for (const scored of [false, true]) {
      const attempt = play("single");
      attempt.before.inning = 9;
      if (scored) attempt.after.score = [0, 1];
      const director = new CueDirector();
      const sample = (progress: number, x: number, heading: number, silent = false) =>
        director.update({
          play: attempt,
          progress,
          silent,
          frame: {
            players: [{ motion: "run", role: "runner", position: [x, 0, x], heading }],
          } as BroadcastFrame,
        });
      expect(sample(0.4, 15, -2.35)).toBe("bat");
      expect(sample(0.5, 14, -2.35)).toBe("run");
      expect(sample(0.76, 5, 0.79)).toBeUndefined();
      expect(sample(0.8, 5, -2.35)).toBe("anticipation");
      expect(sample(0.81, 4, -2.35)).toBeUndefined();
      attempt.eventKey = "silent";
      expect(sample(0.8, 5, -2.35, true)).toBeUndefined();
      expect(sample(0.81, 4, -2.35)).toBeUndefined();
    }
  });

  it.each([15, 30, 60])(
    "does not lose an umpire when the throw arrives on the same frame at %d fps",
    (fps) => {
      for (const kind of ["steal", "caught-stealing"] as const)
        for (const stealBase of [2, 3] as const)
          for (const speed of [2200, 6500, 9000]) {
            const attempt = { ...play(kind), stealBase };
            const director = new CueDirector();
            const heard: string[] = [];
            for (let i = 0; (i * 1000) / fps < broadcastPlayDuration(speed, attempt); i++) {
              const progress = broadcastProgressAtElapsed(speed, attempt, (i * 1000) / fps);
              const marker = director.update({ play: attempt, progress, silent: false });
              if (typeof marker === "object") {
                heard.push(marker.impact);
                if (marker.ruling) heard.push(marker.ruling);
                if (marker.crowd) heard.push(marker.crowd);
              } else if (marker) heard.push(marker);
            }
            expect(heard, kind + " " + stealBase + " " + speed).toEqual(
              kind === "steal"
                ? ["glove", "glove", "safe", "applause"]
                : ["glove", "glove", "groan", "out"],
            );
          }
    },
  );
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
    const out = play("flyout", "home-out");
    expect(director.update({ play: out, progress: 0.67, silent: false })).toBe("glove");
    expect(director.update({ play: out, progress: 0.91, silent: false })).toBe("groan");
    expect(
      director.update({ play: play("strikeout", "away-out", 0), progress: 0.91, silent: false }),
    ).toBe("applause");
    const hit = play("double", "away-hit", 0);
    expect(director.update({ play: hit, progress: 0.979, silent: false })).toBe("glove");
    expect(director.update({ play: hit, progress: 0.99, silent: false })).toBe("gasp");
    expect(
      director.update({ play: play("steal", "home-steal"), progress: 0.91, silent: false }),
    ).toBe("applause");
  });

  it.each([
    [0, false],
    [1, false],
    [0, true],
    [1, true],
  ] as const)(
    "reacts once at mitt closure for batting side %d with third out %s",
    (side, thirdOut) => {
      const director = new CueDirector();
      const catchPlay = play("flyout", "catch", side);
      catchPlay.before.outs = thirdOut ? 2 : 0;
      catchPlay.contact = thirdOut ? "line" : "deep";
      catchPlay.halfChanged = thirdOut;
      const sample = (progress: number, silent = false) =>
        director.update({ play: catchPlay, progress, silent });
      expect(sample(PITCH_CONTACT)).toBe("bat");
      expect(sample(0.669)).toBeUndefined();
      const squeezeAt = (p: number) =>
        sampleBroadcastPlay(catchPlay, p).players.find((a) => a.hands?.holding === "glove")?.hands
          ?.squeeze;
      expect(squeezeAt(0.67)).toBe(0);
      expect(sample(0.67)).toBe("glove");
      expect(sample(0.68)).toBeUndefined();
      expect(squeezeAt(0.685)).toBe(1);
      expect(sample(0.685)).toBe(side ? "groan" : "applause");
      expect(sample(1)).toBeUndefined();
      catchPlay.eventKey = "one-frame";
      expect(sample(0.669)).not.toBe("glove");
      expect(sample(0.69)).toEqual({ impact: "glove", crowd: side ? "groan" : "applause" });
      expect(sample(0.7)).toBeUndefined();
      catchPlay.eventKey = "skip";
      expect(sample(1, true)).toBeUndefined();
      expect(sample(1)).toBeUndefined();
    },
  );

  it.each([false, true])("holds a flyout reaction only for an advancing runner (tag %s)", (tag) => {
    const before: typeof game = {
      ...game,
      atBat: 1,
      outs: 1,
      baseLayout: [0, 1, 0],
      baseRunnerIds: [null, "h1", null],
    };
    const attempt = event(
      before,
      {
        ...before,
        outs: 2,
        baseLayout: tag ? [0, 0, 1] : before.baseLayout,
        baseRunnerIds: tag ? [null, null, "h1"] : before.baseRunnerIds,
      },
      { kind: "flyout", contact: "fly" },
    );
    const director = new CueDirector();
    const sample = (progress: number) =>
      director.update({ play: attempt, progress, silent: false });
    expect(sample(0.67)).toBe("glove");
    expect(sample(0.685)).toBe(tag ? undefined : "groan");
    expect(sample(0.9)).toBeUndefined();
    expect(sample(0.98)).toBe(tag ? "groan" : undefined);
  });

  it.each([false, true])("keeps the cutoff catch and crowd on a double (same frame %s)", (same) => {
    const hit = event(game, game, { kind: "double", contact: "fly" });
    const director = new CueDirector();
    const sample = (progress: number) => director.update({ play: hit, progress, silent: false });
    expect(sample(0.97254)).toBe("glove");
    if (!same) expect(sample(0.979)).toBe("glove");
    expect(sample(0.98043)).toEqual(same ? { impact: "glove", crowd: "gasp" } : "gasp");
    expect(sample(1)).toBeUndefined();
  });

  it("times pitch, return and fly-ball impacts to the visible glove contacts", () => {
    const director = new CueDirector();
    const cue = (kind: BroadcastPlay["kind"], progress: number) =>
      director.update({ play: play(kind), progress, silent: false });
    expect(cue("called-strike", PITCH_CONTACT - 0.001)).toBeUndefined();
    expect(cue("called-strike", PITCH_CONTACT)).toBe("glove");
    expect(cue("called-strike", 0.45)).toBe("strike");
    expect(cue("called-strike", RETURN_CATCH - 0.001)).toBeUndefined();
    expect(cue("called-strike", RETURN_CATCH)).toBe("glove");
    expect(cue("called-strike", RETURN_CATCH + 0.001)).toBeUndefined();
    expect(cue("flyout", PITCH_CONTACT)).toBe("bat");
    expect(cue("flyout", 0.669)).toBeUndefined();
    expect(cue("flyout", 0.67)).toBe("glove");
    expect(cue("flyout", 0.685)).toBe("groan");
    expect(cue("flyout", 0.7)).toBeUndefined();
    expect(cue("single", 0.91)).toBe("glove");
    expect(cue("single", 0.979)).toBeUndefined();
    expect(cue("single", 0.98)).toBe("applause");
    expect(cue("double-play", 0.91)).toBe("glove");
    expect(cue("double-play", 0.954)).toBeUndefined();
    expect(cue("double-play", 0.955)).toBe("glove");
    expect(cue("double-play", 0.97)).toBeUndefined();
    expect(cue("double-play", 0.99)).toBe("groan");
  });

  it("builds anticipation from the previous count and waits for the visible umpire result", () => {
    const director = new CueDirector();
    const pitch = play("strikeout");
    Object.assign(pitch.before, { balls: 3, strikes: 2 });
    pitch.swung = false;
    const sample = (progress: number) => director.update({ play: pitch, progress, silent: false });
    expect(sample(0.05)).toBe("anticipation");
    expect(sample(0.36)).toBe("glove");
    expect(sample(0.375)).toBeUndefined();
    expect(sample(0.44)).toBeUndefined();
    expect(sample(0.46)).toBe("strike");
    expect(sample(0.58)).toBeUndefined();
    pitch.eventKey = "swing";
    pitch.swung = true;
    expect(sample(0.36)).toBe("glove");
    expect(sample(0.58)).toBeUndefined();
    pitch.eventKey = "third out";
    pitch.swung = false;
    pitch.halfChanged = true;
    expect(sample(0.36)).toBe("glove");
    expect(sample(0.58)).toBeUndefined();
  });
  it("keeps a barehand bunt pickup quiet until the throw reaches the bag", () => {
    const director = new CueDirector();
    const bunt = {
      ...play("groundout"),
      contact: "ground" as const,
      forceBase: 1 as const,
      bunt: true,
    };
    const sample = (progress: number) => director.update({ play: bunt, progress, silent: false });
    expect(sample(0.36)).toBe("bat");
    expect(sample(0.69)).toBeUndefined();
    expect(sample(0.82)).toBe("glove");
  });
  it("does not invent a relay impact for a legacy double play missing a force target", () => {
    const director = new CueDirector();
    const legacy = { ...play("double-play"), forceBase: undefined };
    const sample = (progress: number) => director.update({ play: legacy, progress, silent: false });
    expect(sample(0.69)).toBe("glove");
    expect(sample(0.82)).toBeUndefined();
    expect(sample(0.97)).toBeUndefined();
  });

  it("plays the backstop only for fouls actually deflected into the mesh", () => {
    const variants = new Set<boolean>();
    for (let pitchKey = 1; pitchKey < 20; pitchKey++) {
      const director = new CueDirector();
      const foul = play("foul");
      foul.after.pitchKey = pitchKey;
      const collision = hitsBackstop(foul);
      variants.add(collision);
      const sample = (progress: number) => director.update({ play: foul, progress, silent: false });
      expect(sample(PITCH_CONTACT)).toBe("bat");
      expect(sample(0.669)).toBeUndefined();
      expect(sample(0.67)).toBe(collision ? "backstop" : undefined);
      expect(sample(0.68)).toBeUndefined();
    }
    expect(variants.size).toBe(2);
  });

  it("calls a steal safe after the bag or out only after the tag", () => {
    const director = new CueDirector();
    const caught = play("caught-stealing");
    const sample = (progress: number) => director.update({ play: caught, progress, silent: false });
    expect(sample(0.85)).toBe("glove");
    expect(sample(0.944)).toBeUndefined();
    expect(sample(0.948)).toBe("groan");
    expect(sample(0.98)).toBe("out");
    const steal = play("steal");
    expect(director.update({ play: steal, progress: 0.85, silent: false })).toBe("glove");
    expect(director.update({ play: steal, progress: 0.88, silent: false })).toBe("safe");
  });
  it("cheers once after the wall crossing, even before settlement, unless skipped", () => {
    const director = new CueDirector();
    const scoring = play("home-run");
    scoring.after.score = [0, 1];
    const update = (progress: number, silent = false) =>
      director.update({ play: scoring, progress, silent });
    expect(update(0.36)).toBe("bat");
    expect(update(0.669)).toBeUndefined();
    expect(update(0.67)).toBe("cheer");
    expect(update(0.99)).toBeUndefined();
    expect(update(1)).toBeUndefined();
    scoring.eventKey = "skipped";
    expect(update(0.36)).toBe("bat");
    expect(update(1, true)).toBeUndefined();
    expect(update(1)).toBeUndefined();
  });

  it("emits footsteps and slides only when the corresponding actor is sampled", () => {
    const director = new CueDirector();
    const steal = play("steal");
    const run = { players: [{ motion: "run", role: "runner" }] } as BroadcastFrame;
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
    expect(director.update({ play: play("groundout"), progress: 0.91, silent: false })).toBe(
      "groan",
    );
    expect(director.update({ play: play("flyout"), progress: 0.8, silent: false })).toEqual({
      impact: "glove",
      crowd: "groan",
    });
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
