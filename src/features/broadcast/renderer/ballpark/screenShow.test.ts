import { describe, expect, it } from "vitest";

import type { BoardStats, ScoreboardFeed } from "../types";
import { createProgramme, wantsNoise } from "./screenShow";

const STATS: BoardStats = {
  runs: [[], []],
  hits: [0, 0],
  homers: [0, 0],
  strikeouts: [0, 0],
  batter: { id: "b", name: "Al Ortiz", today: null },
  pitcher: { name: "Theo Vance", pitches: 0, strikeouts: 0 },
  scoringPosition: false,
  final: false,
};

const feed = (
  change: Partial<Omit<ScoreboardFeed, "stats">> = {},
  stats: Partial<BoardStats> = {},
): ScoreboardFeed => ({
  away: "AWY",
  home: "HOM",
  score: [0, 0],
  inning: 3,
  half: 1,
  balls: 0,
  strikes: 0,
  outs: 0,
  ...change,
  stats: { ...STATS, ...stats },
});

describe("the big screen's programme", () => {
  it("welcomes people until a game is on, then shows who is up", () => {
    const programme = createProgramme();
    expect(programme.at(0).page.kind).toBe("welcome");
    programme.follow({ ...feed(), stats: undefined }, 0);
    expect(programme.at(1).page.kind).toBe("welcome");
    programme.follow(feed(), 2);
    expect(programme.at(3).page.kind).toBe("batter");
  });

  it("celebrates a home run by the home side, then goes back to the batter", () => {
    const programme = createProgramme();
    programme.follow(feed(), 0);
    programme.follow(feed({ score: [0, 4] }, { homers: [0, 1] }), 10);
    expect(programme.at(11).page).toEqual({ kind: "shout", shout: "homerun", count: 4 });
    expect(programme.at(30).page.kind).toBe("batter");
  });

  it("keeps quiet about anything good for the visitors", () => {
    const programme = createProgramme();
    programme.follow(feed({ half: 0 }), 0);
    programme.follow(feed({ half: 0, score: [2, 0] }, { homers: [1, 0], strikeouts: [1, 0] }), 5);
    expect(programme.at(6).page.kind).toBe("batter");
  });

  it("does not celebrate the past when a saved game opens or a play is taken back", () => {
    const programme = createProgramme();
    programme.follow(feed({ score: [1, 5] }, { homers: [0, 2] }), 0);
    expect(programme.at(1).page.kind).toBe("batter");
    programme.follow(feed({ score: [1, 1], inning: 2 }), 5);
    programme.follow(feed({ score: [1, 1], inning: 2, balls: 1 }), 6);
    expect(programme.at(7).page.kind).toBe("batter");
  });

  it("shows the score between innings until the next pitch", () => {
    const programme = createProgramme();
    programme.follow(feed({ half: 0, outs: 2 }), 0);
    programme.follow(feed({ half: 1 }), 5);
    expect(programme.at(20).page.kind).toBe("break");
    programme.follow(feed({ half: 1, balls: 1 }), 30);
    expect(programme.at(31).page.kind).toBe("batter");
  });

  it("puts on a show in some breaks, after the score, and drops it for the next pitch", () => {
    const programme = createProgramme();
    programme.follow(feed({ half: 1, inning: 2, outs: 2 }), 0);
    programme.follow(feed({ half: 0, inning: 3 }), 10);
    expect(programme.at(12).page.kind).toBe("break");
    expect(programme.at(16).page.kind).toBe("show");
    expect(programme.at(40).page.kind).toBe("break");
    programme.follow(feed({ half: 0, inning: 3, balls: 1 }), 20);
    expect(programme.at(20).page.kind).toBe("batter");
  });

  it("asks for noise only when it matters, and not again and again", () => {
    expect(wantsNoise(feed({ half: 0, strikes: 2, outs: 2 }))).toBe(true);
    expect(wantsNoise(feed({ half: 1, strikes: 2, outs: 2 }))).toBe(false);
    expect(wantsNoise(feed({ half: 1, inning: 8 }, { scoringPosition: true }))).toBe(true);
    expect(wantsNoise(feed({ half: 0, strikes: 2, outs: 2, score: [9, 0] }))).toBe(false);

    const programme = createProgramme();
    const big = feed({ half: 0, strikes: 2, outs: 2 });
    programme.follow(big, 0);
    expect(programme.at(1).page.kind).toBe("noise");
    // The pitch is thrown: the request is over, and a foul ball does not bring it straight back.
    programme.follow(feed({ half: 0, strikes: 1, outs: 2 }), 3);
    expect(programme.at(3).page.kind).toBe("batter");
    programme.follow(big, 12);
    expect(programme.at(13).page.kind).toBe("batter");
    programme.follow({ ...big, balls: 1 }, 70);
    expect(programme.at(71).page.kind).toBe("noise");
  });
});
