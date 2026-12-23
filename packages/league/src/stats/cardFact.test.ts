import { describe, expect, it } from "vitest";

import { cardFact, type CardFactInput } from "./cardFact";
import type { BatterGameStatRecord, PitcherGameStatRecord } from "./types";

const bat = (gameId: string, line: Partial<BatterGameStatRecord["batting"]>) =>
  ({
    gameId,
    playerId: "p",
    teamId: "us",
    opponentTeamId: "gulls",
    batting: { atBats: 4, hits: 0, walks: 0, homers: 0, sacFlies: 0, rbi: 0, ...line },
  }) as BatterGameStatRecord;

const pitch = (gameId: string, line: Partial<PitcherGameStatRecord>) =>
  ({
    gameId,
    playerId: "p",
    teamId: "us",
    opponentTeamId: "gulls",
    outsPitched: 27,
    hitsAllowed: 6,
    runsAllowed: 3,
    earnedRuns: 3,
    strikeoutsRecorded: 2,
    ...line,
  }) as PitcherGameStatRecord;

const fact = (input: Partial<CardFactInput>) =>
  cardFact({
    batting: [],
    pitching: [],
    seasons: [],
    careerGameIds: new Set(),
    teamName: () => "Harbor Gulls",
    ...input,
  });

const season = (gameIds: string[], isChampion = false) => ({
  name: "Alpha, Season 1",
  gameIds: new Set(gameIds),
  teamGames: gameIds.length,
  isChampion,
});

const ids = (count: number) => Array.from({ length: count }, (_, i) => `g${i}`);

describe("cardFact", () => {
  it.each([
    [{ hitsAllowed: 0, runsAllowed: 0 }, "Pitched 9 hitless innings"],
    [{ runsAllowed: 0 }, "Pitched 9 scoreless innings"],
    [{ strikeoutsRecorded: 11 }, "Struck out 11 batters"],
  ])("tells of a great game on the mound", (line, start) => {
    expect(fact({ pitching: [pitch("g1", line)] })).toBe(
      `${start} in one game against the Harbor Gulls.`,
    );
  });

  it.each([
    [{ homers: 3, hits: 4 }, "Hit 3 home runs"],
    [{ hits: 5 }, "Had 5 hits"],
  ])("tells of a great game at the plate", (line, start) => {
    expect(fact({ batting: [bat("g1", line)] })).toBe(
      `${start} in one game against the Harbor Gulls.`,
    );
  });

  it("tells of a season with enough playing time", () => {
    const batting = ids(3).map((id) => bat(id, { atBats: 4, hits: 2 }));
    expect(fact({ batting, seasons: [season(ids(3))] })).toBe("Hit .500 in Alpha, Season 1.");
    // The same games in a season that went on without the player.
    expect(fact({ batting, seasons: [{ ...season(ids(3)), teamGames: 14 }] })).toBeNull();
    const pitching = ids(3).map((id) => pitch(id, { outsPitched: 18, earnedRuns: 1 }));
    expect(fact({ pitching, seasons: [season(ids(3))] })).toBe(
      "Had a 1.50 ERA in Alpha, Season 1.",
    );
  });

  it("tells of a long career, in league games only", () => {
    const batting = ids(13).map((id) => bat(id, { homers: 2, hits: 2, atBats: 9 }));
    expect(fact({ batting, careerGameIds: new Set(ids(13)) })).toBe(
      "Has hit 26 home runs in league games.",
    );
    expect(fact({ batting, careerGameIds: new Set(ids(5)) })).toBeNull();
    const pitching = ids(10).map((id) => pitch(id, { strikeoutsRecorded: 6 }));
    expect(fact({ pitching, careerGameIds: new Set(ids(10)) })).toBe(
      "Has struck out 60 batters in league games.",
    );
  });

  it("tells of a title only to someone who played for it", () => {
    const seasons = [season(["g1"], true)];
    expect(fact({ batting: [bat("g1", {})], seasons })).toBe(
      "Played for the champions of Alpha, Season 1.",
    );
    expect(fact({ batting: [bat("other", {})], seasons })).toBeNull();
  });
});
