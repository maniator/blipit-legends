import { describe, expect, it } from "vitest";

import { nextInLine, seasonLineOf, seasonsOfSameLeague, withRemappedLine } from "./seasonLine";
import type { SeasonRecord } from "./types";

const makeSeason = (id: string, overrides: Partial<SeasonRecord> = {}): SeasonRecord => ({
  id,
  name: id,
  status: "complete",
  createdAt: 1,
  preset: "mini",
  seasonLength: "sprint",
  masterSeed: id,
  leagues: [],
  currentGameDay: 0,
  rulesetVersion: 1,
  ...overrides,
});

const inLine = (firstSeasonId: string, number: number) => ({
  featureFlags: { line: { firstSeasonId, number } },
});

const first = makeSeason("s1");
const second = makeSeason("s2", { ...inLine("s1", 2), createdAt: 2 });
const stranger = makeSeason("other");

describe("seasonLineOf", () => {
  it("makes a season without a stored place the first of its own league", () => {
    expect(seasonLineOf(first)).toEqual({ firstSeasonId: "s1", number: 1 });
  });

  it("reads the stored place", () => {
    expect(seasonLineOf(second)).toEqual({ firstSeasonId: "s1", number: 2 });
  });

  it.each([
    null,
    "s1",
    {},
    { firstSeasonId: "s1" },
    { firstSeasonId: "s1", number: "2" },
    { firstSeasonId: "s1", number: 1.5 },
    { firstSeasonId: "s1", number: 0 },
  ])("ignores a place it can't read: %j", (line) => {
    expect(seasonLineOf(makeSeason("s9", { featureFlags: { line } }))).toEqual({
      firstSeasonId: "s9",
      number: 1,
    });
  });
});

describe("seasonsOfSameLeague", () => {
  it("finds them from any of its seasons, in the order they were played", () => {
    const all = [stranger, second, first];
    expect(seasonsOfSameLeague(first, all)).toEqual([first, second]);
    expect(seasonsOfSameLeague(second, all)).toEqual([first, second]);
  });

  it("still finds the others when the first season is gone", () => {
    const third = makeSeason("s3", inLine("s1", 3));
    expect(seasonsOfSameLeague(third, [third, second])).toEqual([second, third]);
  });
});

describe("nextInLine", () => {
  it("goes on from the latest finished season, whichever one is asked about", () => {
    const next = { after: second, line: { firstSeasonId: "s1", number: 3 }, isRestart: false };
    expect(nextInLine(first, [first, second, stranger])).toEqual(next);
    expect(nextInLine(second, [first, second, stranger])).toEqual(next);
  });

  it("offers an abandoned season's number again", () => {
    const abandoned = { ...second, status: "abandoned" as const };
    expect(nextInLine(abandoned, [first, abandoned])).toEqual({
      after: first,
      line: { firstSeasonId: "s1", number: 2 },
      isRestart: true,
    });
  });

  it("offers nothing before the first season is finished", () => {
    expect(nextInLine(first, [{ ...first, status: "active" }])).toBeNull();
    expect(nextInLine(first, [{ ...first, status: "abandoned" }])).toBeNull();
  });
});

describe("withRemappedLine", () => {
  const newIds = new Map([["s1", "s1-copy"]]);

  it("points at the first season's new id and keeps other marks", () => {
    const marked = { ...second, featureFlags: { ...second.featureFlags, other: true } };
    expect(withRemappedLine(marked, newIds).featureFlags).toEqual({
      line: { firstSeasonId: "s1-copy", number: 2 },
      other: true,
    });
  });

  it("leaves a first season, and one whose first season kept its id, as they are", () => {
    expect(withRemappedLine(first, newIds)).toBe(first);
    expect(withRemappedLine(second, new Map())).toBe(second);
  });
});
