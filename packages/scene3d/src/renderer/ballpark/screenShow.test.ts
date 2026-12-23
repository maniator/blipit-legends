import { describe, expect, it } from "vitest";

import { showFor } from "../../bigscreen";
import { SPONSORS } from "../../timeline/commercials";
import type { Pacing } from "../../timeline/types";
import type { BoardStats, ScoreboardFeed } from "../types";
import { createProgramme, showBefore, wantsNoise } from "./screenShow";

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
    programme.follow(feed({ score: [0, 4] }, { homers: [0, 1], hits: [0, 1] }), 10);
    expect(programme.at(11).page).toEqual({ kind: "shout", shout: "homerun", count: 4 });
    expect(programme.at(30).page.kind).toBe("batter");
  });

  it("does not take the next highlight for the next thing that happened", () => {
    const programme = createProgramme();
    programme.follow(feed({ moment: 5 }), 0);
    programme.follow(feed({ moment: 9, score: [0, 3] }), 10);
    expect(programme.at(11).page.kind).toBe("batter");
    programme.follow(feed({ moment: 9, score: [0, 4] }), 12);
    expect(programme.at(13).page.kind).toBe("shout");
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
    programme.follow(feed({ inning: 1, half: 0, outs: 2 }), 0);
    programme.follow(feed({ inning: 1, half: 1 }), 5);
    expect(programme.at(20).page.kind).toBe("break");
    expect(programme.between).toBe(true);
    programme.follow(feed({ inning: 1, half: 1, balls: 1 }), 30);
    expect(programme.between).toBe(false);
    expect(programme.at(31).page.kind).toBe("batter");
  });

  it("turns to the batter when the first pitch is hit safely, which leaves the count as it was", () => {
    const programme = createProgramme();
    programme.follow(feed({ half: 0, outs: 2 }), 0);
    programme.follow(feed(), 5);
    programme.follow(feed({}, { hits: [0, 1] }), 30);
    expect(programme.at(31).page.kind).toBe("batter");
  });

  it("opens a saved game on the batter, whatever the half", () => {
    const programme = createProgramme();
    programme.follow({ ...feed({ inning: 1, half: 0 }), stats: undefined }, 0);
    programme.follow(feed({ inning: 5, score: [2, 4] }, { homers: [0, 1] }), 0);
    expect(programme.at(1).page.kind).toBe("batter");
    // Another save of the same game, further on: nothing in it is news.
    programme.follow(feed({ inning: 8, score: [2, 6] }, { homers: [0, 2] }), 9);
    expect(programme.at(10).page.kind).not.toBe("shout");
  });

  it("puts on one race and one cap game a night, never during the stretch", () => {
    const seen = new Set<string>();
    for (let game = 0; game < 60; game++) {
      const shows: string[] = [];
      for (let inning = 1; inning <= 9; inning++)
        for (const half of [0, 1] as const) {
          const seed = showBefore({ ...feed({ inning, half }), game: String(game) });
          if (!seed) continue;
          expect([inning, half]).not.toEqual([7, 1]);
          shows.push(showFor(seed));
          seen.add(seed);
        }
      expect(shows.sort()).toEqual(["caps", "derby"]);
    }
    expect(seen.size).toBe(120);
  });

  it("fits the show into the break, after the score, and drops it for the next pitch", () => {
    const at = [...Array(18).keys()]
      .map((n) => ({ inning: 1 + (n >> 1), half: (n % 2) as 0 | 1 }))
      .find((when) => showBefore({ ...feed(when), game: "g" }))!;
    const before = { inning: at.half ? at.inning : at.inning - 1, half: (1 - at.half) as 0 | 1 };
    const play = (pacing: Pacing) => {
      const programme = createProgramme();
      programme.follow({ ...feed({ ...before, outs: 2 }), game: "g", pacing }, 0);
      programme.follow({ ...feed(at), game: "g", pacing }, 10);
      return programme;
    };
    const calm = play("realistic");
    expect(calm.at(12).page.kind).toBe("break");
    expect(calm.at(16).page).toMatchObject({ kind: "show", seconds: 16 });
    expect(calm.at(40).page.kind).toBe("break");
    calm.follow({ ...feed({ ...at, balls: 1 }), game: "g" }, 20);
    expect(calm.at(20).page.kind).toBe("batter");
    expect(play("brisk").at(14).page).toMatchObject({ kind: "show", seconds: 8 });
    expect(play("fast").at(16).page.kind).toBe("break");
  });

  it("cheers a home win before the final score, and not a visitors' win", () => {
    const programme = createProgramme();
    programme.follow(feed({ inning: 9, score: [2, 2] }), 0);
    programme.follow(feed({ inning: 9, score: [2, 3] }, { final: true, homers: [0, 1] }), 5);
    expect(programme.at(6).page).toMatchObject({ kind: "shout", shout: "win" });
    expect(programme.at(60).page.kind).toBe("final");
    const lost = createProgramme();
    lost.follow(feed({ inning: 9, score: [3, 2], outs: 2 }), 0);
    lost.follow(feed({ inning: 9, score: [3, 2], outs: 3 }, { final: true }), 5);
    expect(lost.at(6).page.kind).toBe("final");
  });

  it("calls a grand slam only when one swing brought in all four", () => {
    const programme = createProgramme();
    programme.follow(feed(), 0);
    programme.follow(feed({ score: [0, 4] }, { homers: [0, 1], hits: [0, 2] }), 10);
    expect(programme.at(11).page).toMatchObject({ shout: "homerun", count: 1 });
  });

  it("asks for noise only when it matters, and only a few times a game", () => {
    const big = feed({ half: 0, strikes: 2, outs: 2, inning: 8 });
    expect(wantsNoise(big)).toBe(true);
    expect(wantsNoise({ ...big, half: 1 })).toBe(false);
    expect(wantsNoise({ ...big, outs: 1 })).toBe(false);
    expect(wantsNoise({ ...big, score: [9, 0] })).toBe(false);
    expect(wantsNoise({ ...big, inning: 2 })).toBe(false);
    expect(wantsNoise(feed({ half: 1, inning: 8, outs: 2 }, { scoringPosition: true }))).toBe(true);

    const programme = createProgramme();
    let asked = 0;
    for (let i = 0; i < 40; i++) {
      programme.follow(big, i * 60);
      if (programme.at(i * 60 + 1).page.kind === "noise") asked++;
      // The pitch is thrown: the request is over.
      programme.follow({ ...big, strikes: 1 }, i * 60 + 3);
      expect(programme.at(i * 60 + 3).page.kind).toBe("batter");
    }
    expect(asked).toBe(4);
  });
});

describe("the joke commercials", () => {
  const over = feed({ inning: 1, half: 0, outs: 2 }, { hits: [1, 0] });
  const between = (change: Partial<Omit<ScoreboardFeed, "stats">> = {}) =>
    feed({ inning: 1, half: 1, commercial: "kestrel", ...change }, { hits: [1, 0] });

  const goToBreak = (change: Partial<Omit<ScoreboardFeed, "stats">> = {}) => {
    const programme = createProgramme();
    programme.follow(over, 0);
    programme.follow(between(change), 10);
    return programme;
  };
  const kinds = (programme: ReturnType<typeof createProgramme>, from: number, to: number) => {
    const seen = new Set<string>();
    for (let t = from; t < to; t += 0.25) seen.add(programme.at(t).page.kind);
    return [...seen];
  };

  it("shows the score, one commercial, and the score again", () => {
    expect(kinds(goToBreak(), 10, 60)).toEqual(["break", "commercial"]);
    const programme = goToBreak();
    const up = Array.from({ length: 200 }, (_, i) => programme.at(10 + i / 10).page.kind);
    expect(up.at(0)).toBe("break");
    expect(up.at(-1)).toBe("break");
    const seconds = up.filter((kind) => kind === "commercial").length / 10;
    expect(seconds).toBeGreaterThan(6);
    expect(seconds).toBeLessThan(11);
  });

  it.each(["fast", "instant"] as const)("has no time for one at %s", (pacing) => {
    expect(kinds(goToBreak({ pacing }), 10, 60)).toEqual(["break"]);
  });

  it("is only up in the break, though the feed names the sponsor all half long", () => {
    const programme = goToBreak();
    programme.follow(feed({ ...between(), balls: 1 }, { hits: [1, 0] }), 13);
    expect(kinds(programme, 13, 40)).toEqual(["batter"]);
  });

  it("never takes the place of a show", () => {
    for (let game = 0; game < 40; game++)
      for (let inning = 2; inning <= 9; inning++) {
        const next = feed({ inning, half: 0, game: `g${game}`, commercial: "gumlark" });
        if (!showBefore(next)) continue;
        const programme = createProgramme();
        programme.follow(feed({ inning: inning - 1, half: 1, outs: 2, game: `g${game}` }), 0);
        programme.follow(next, 10);
        expect(kinds(programme, 10, 40)).toEqual(["break", "show"]);
      }
  });

  it("waits for a voice that will read it, and follows its three lines", () => {
    const programme = goToBreak({ commercialLine: null });
    expect(kinds(programme, 10, 16)).toEqual(["break"]);
    programme.follow(between({ commercialLine: 0 }), 16);
    const reading = programme.at(18);
    expect(reading).toMatchObject({ since: 16, page: { beats: { asks: Infinity } } });
    programme.follow(between({ commercialLine: 1 }), 19.5);
    expect(programme.at(20).page).toMatchObject({ beats: { asks: 3.5, answers: Infinity } });
    programme.follow(between({ commercialLine: 2 }), 21);
    const { page, since } = programme.at(22);
    expect(since).toBe(16);
    expect(page).toMatchObject({ beats: { asks: 3.5, answers: 5 } });
    const { punch } = (page as { beats: { punch: number } }).beats;
    expect(punch).toBeGreaterThan(5);
    expect(kinds(programme, 21, 40)).toEqual(["commercial", "break"]);
  });

  it("goes when the next batter gets a pitch, whoever is still talking", () => {
    const programme = goToBreak({ commercialLine: null });
    programme.follow(between({ commercialLine: 0 }), 12);
    programme.follow(feed({ ...between({ commercialLine: 0 }), strikes: 1 }, { hits: [1, 0] }), 14);
    expect(programme.at(14).page.kind).toBe("batter");
  });

  it("lets a strikeout that ended the half finish first, and then plays from the top", () => {
    const struck = { hits: [1, 0], strikeouts: [0, 1] } as const;
    const next = { ...between(), stats: { ...STATS, ...struck } };
    const programme = createProgramme();
    programme.follow(over, 0);
    programme.follow(next, 10);
    expect(programme.at(10).page.kind).toBe("shout");
    const start = [...Array(100).keys()].map((i) => programme.at(10 + i / 10));
    const first = start.find(({ page }) => page.kind === "commercial")!;
    expect(first.since).toBeCloseTo(14.5, 5);
    // A brisk break has no room for both.
    const brisk = createProgramme();
    brisk.follow({ ...over, pacing: "brisk" }, 0);
    brisk.follow({ ...next, commercial: "whistlestop", pacing: "brisk" }, 10);
    expect(kinds(brisk, 10, 40)).toEqual(["shout", "break"]);
  });

  it("still tells the joke when the question was never heard", () => {
    const programme = goToBreak({ commercialLine: 0 });
    programme.follow(between({ commercialLine: 2 }), 14);
    expect(programme.at(15).page).toMatchObject({ beats: { asks: 4, answers: 4 } });
  });

  it.each([null, undefined])("gives way when the voice is cut off (%s)", (commercialLine) => {
    const programme = goToBreak({ commercialLine: 0 });
    expect(programme.at(11).page.kind).toBe("commercial");
    programme.follow(between({ commercialLine }), 12);
    expect(programme.at(12).page.kind).toBe("break");
  });

  it("does not wait for ever for a voice that never goes on", () => {
    expect(goToBreak({ commercialLine: 0 }).at(40).page.kind).toBe("break");
  });

  it("goes ahead by itself when the voice never comes, if there is time", () => {
    const programme = goToBreak({ commercialLine: null });
    programme.follow(between(), 13);
    expect(programme.at(13).page).toMatchObject({ kind: "commercial", beats: { asks: 2.75 } });
    const late = goToBreak({ commercialLine: null });
    late.follow(between(), 28);
    expect(kinds(late, 28, 50)).toEqual(["break"]);
  });

  it.each(SPONSORS)("has time for %s in a brisk break", (commercial) => {
    expect(kinds(goToBreak({ commercial, pacing: "brisk" }), 10, 40)).toContain("commercial");
  });

  it("leaves highlights alone", () => {
    const programme = createProgramme();
    programme.follow({ ...over, moment: 4 }, 0);
    programme.follow(between({ moment: 4 }), 10);
    expect(kinds(programme, 10, 40)).toEqual(["break"]);
  });

  it("stops at once when the viewer speeds up, and never starts at that pace", () => {
    const programme = goToBreak();
    expect(programme.at(13).page.kind).toBe("commercial");
    programme.follow(between({ pacing: "instant" }), 13);
    expect(programme.at(13).page.kind).toBe("break");
    expect(goToBreak({ pacing: "fast", commercialLine: 0 }).at(11).page.kind).toBe("break");
  });

  it("starts afresh when the viewer skips from one break into the next", () => {
    const programme = goToBreak();
    programme.follow(feed({ inning: 2, half: 0 }, { hits: [1, 0] }), 13);
    expect(programme.at(13)).toMatchObject({ page: { kind: "break" }, since: 13 });
  });
});
