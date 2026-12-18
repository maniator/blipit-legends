import { describe, expect, it } from "vitest";

import { afterPlay, transitionMusic } from "./musicCue";

const before = {
  inning: 3,
  atBat: 1,
  pitchKey: 8,
  strikes: 1,
  balls: 1,
  score: [0, 0],
  teams: ["Road", "Home"],
  gameOver: false,
  baseLayout: [0, 0, 0],
} as const;
const after = { ...before, pitchKey: 9 };
const batting = { before, after };
const visitor = { ...before, atBat: 0 } as const;
const visitors = { before: visitor, after: { ...visitor, pitchKey: 9 } };

describe("stadium score selection", () => {
  it("distinguishes a home score, homer, victory, ordinary entrances and road results", () => {
    const score = { ...after, score: [0, 1] };
    expect(afterPlay({ ...batting, kind: "single", after: score })).toBe("run");
    expect(afterPlay({ ...batting, kind: "home-run", after: score })).toBe("homer");
    expect(afterPlay({ ...batting, kind: "home-run", after: { ...score, gameOver: true } })).toBe(
      "victory",
    );
    expect(afterPlay({ ...visitors, kind: "strikeout", after: { ...score, gameOver: true } })).toBe(
      "victory",
    );
    expect(afterPlay({ ...batting, kind: "walk" })).toBe("entrance");
    expect(afterPlay({ ...visitors, kind: "strikeout" })).toBe("strikeout");
    expect(afterPlay({ ...visitors, kind: "double-play" })).toBe("defense");
    expect(afterPlay({ ...batting, kind: "strikeout" })).toBeUndefined();
    for (const kind of ["home-run", "double"] as const)
      expect(
        afterPlay({ ...visitors, kind, after: { ...visitor, score: [1, 0] } }),
      ).toBeUndefined();
    expect(
      afterPlay({ ...batting, kind: "flyout", after: { ...after, score: [1, 0], gameOver: true } }),
    ).toBe("closing");
  });

  it("reserves tension for a newly known close count or late threat without repeating on fouls", () => {
    const ball = { kind: "ball", ...batting } as const;
    expect(afterPlay(ball)).toBeUndefined();
    const loaded = { ...after, strikes: 2, balls: 3 };
    expect(afterPlay({ ...ball, before: { ...before, strikes: 2, balls: 2 }, after: loaded })).toBe(
      "tension",
    );
    expect(
      afterPlay({
        ...ball,
        before: { ...before, score: [0, 9] },
        after: { ...loaded, score: [0, 9] },
      }),
    ).toBeUndefined();
    expect(afterPlay({ ...ball, kind: "foul", before: loaded, after: loaded })).toBeUndefined();
    expect(
      afterPlay({
        ...ball,
        kind: "called-strike",
        after: { ...after, inning: 8, strikes: 2 },
        before: { ...before, inning: 8 },
      }),
    ).toBe("tension");
    expect(
      afterPlay({
        ...ball,
        kind: "swinging-strike",
        after: { ...after, strikes: 2, baseLayout: [0, 1, 0] },
      }),
    ).toBe("tension");
    expect(afterPlay({ ...ball, kind: "shift" })).toBeUndefined();
  });

  it("identifies the actual seventh-inning exchange and keeps extra innings ordinary", () => {
    const change = {
      kind: "flyout",
      before: { ...visitor, inning: 7 },
      after: { ...after, inning: 7 },
    } as const;
    expect(afterPlay(change)).toBe("stretch");
    expect(
      afterPlay({ ...change, before: { ...visitor, inning: 10 }, after: { ...after, inning: 10 } }),
    ).toBe("break");
    expect(afterPlay({ ...change, after: { ...after, inning: 8 } })).toBe("break");
  });

  it("follows the full changeover, carries music across cuts and seeks on the game clock", () => {
    const cue = { key: "one", park: "Home", song: "break", duration: 11.5 } as const;
    expect(transitionMusic(cue, 0)).toBeUndefined();
    const beforeCut = transitionMusic(cue, 0.37)!;
    const afterCut = transitionMusic(cue, 0.47)!;
    expect(afterCut.key).toBe(beforeCut.key);
    expect(afterCut.elapsed - beforeCut.elapsed).toBeCloseTo(1.15);
    expect(transitionMusic(cue, 1)).toBeUndefined();
    expect(transitionMusic({ ...cue, song: "stretch", duration: 18 }, 0.5)?.elapsed).toBeCloseTo(
      4.824,
    );
  });
});
