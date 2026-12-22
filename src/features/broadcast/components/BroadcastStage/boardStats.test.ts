import { inningCell } from "@blipit/scene3d/renderer/ballpark/screenPages";
import { createProgramme } from "@blipit/scene3d/renderer/ballpark/screenShow";
import type { TeamLook } from "@blipit/scene3d/renderer/types";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import { scoreboardFeed } from "./boardStats";

const LOOKS = ["AWY", "HOM"].map((abbreviation, i) => ({
  primary: "#123456",
  secondary: "#ffffff",
  home: i === 1,
  abbreviation,
})) as [TeamLook, TeamLook];

const ABOUT = { game: "abc", pacing: "realistic" } as const;

const sum = (numbers: readonly number[]): number => numbers.reduce((a, b) => a + b, 0);

describe("scoreboardFeed", () => {
  it("starts empty", () => {
    const { stats, score } = scoreboardFeed(makeMatchupState(), LOOKS, ABOUT);
    expect(score).toEqual([0, 0]);
    expect(stats).toMatchObject({ hits: [0, 0], homers: [0, 0], strikeouts: [0, 0], final: false });
    expect(stats!.batter.today).toBeNull();
    expect(stats!.batter.name).not.toBe("");
  });

  it("adds up after every play of whole games", () => {
    for (const seed of [11, 23]) {
      const { events, final } = playGame(seed);
      for (const { after } of events) {
        const { stats, score, inning } = scoreboardFeed(after, LOOKS, ABOUT);
        expect(stats!.runs.map(sum)).toEqual(score);
        expect(Math.max(...stats!.runs.map((line) => line.length))).toBeLessThanOrEqual(inning);
        expect(stats!.runs.flat().every(Number.isInteger)).toBe(true);
        for (const team of [0, 1] as const)
          expect(stats!.hits[team]).toBeGreaterThanOrEqual(stats!.homers[team]);
      }
      const last = scoreboardFeed(final, LOOKS, ABOUT);
      // A strikeout belongs to the side that was pitching.
      const struckOut = (team: 0 | 1) => final.strikeoutLog.filter((k) => k.team === team).length;
      expect(last.stats!.strikeouts).toEqual([struckOut(1), struckOut(0)]);
      expect(last.stats!.final).toBe(true);
    }
  });

  it("never leaves the page between innings up once a pitch has been thrown", () => {
    let breaks = 0;
    for (const seed of [101, 212, 286]) {
      const programme = createProgramme();
      playGame(seed).events.forEach(({ kind, before, after }, i) => {
        if (i === 0) programme.follow(scoreboardFeed(before, LOOKS, ABOUT), 0);
        programme.follow(scoreboardFeed(after, LOOKS, ABOUT), (i + 1) * 20);
        const turned = before.inning !== after.inning || before.atBat !== after.atBat;
        const { kind: page } = programme.at((i + 1) * 20 + 15).page;
        if (page === "break") breaks++;
        if (kind === "pitch" && !turned) expect(page, `${seed}: play ${i}`).not.toBe("break");
      });
      expect(programme.at(1e6).page.kind).toBe("final");
    }
    expect(breaks).toBeGreaterThan(30);
  });

  it("marks the last half as not needed when the home side has already won", () => {
    let spared = 0;
    for (let seed = 101; seed < 131 && spared < 2; seed++) {
      const { events, final } = playGame(seed);
      const batted = events.some(
        ({ kind, before }) => kind === "pitch" && before.atBat === 1 && before.inning >= 9,
      );
      const feed = scoreboardFeed(final, LOOKS, ABOUT);
      const last = inningCell(feed, 1, feed.inning);
      if (batted) expect(last).toMatch(/\d/);
      else {
        spared++;
        expect(last).toBe("X");
      }
    }
    expect(spared).toBeGreaterThan(0);
  });

  it("leaves innings out when an old save does not know them", () => {
    const feed = scoreboardFeed({ ...makeMatchupState(), score: [3, 1], inning: 5 }, LOOKS, ABOUT);
    expect(inningCell(feed, 0, 2)).toBeNull();
  });
});
