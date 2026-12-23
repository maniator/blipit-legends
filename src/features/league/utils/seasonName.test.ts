import { describe, expect, it } from "vitest";

import { freeSeasonName, nextSeasonName, SEASON_NAME_MAX_LENGTH } from "./seasonName";

describe("freeSeasonName", () => {
  it("adds the first number that no league has yet", () => {
    expect(freeSeasonName("New League", ["Coast League"])).toBe("New League");
    expect(freeSeasonName("New League", ["New League", "new league 2"])).toBe("New League 3");
  });
});

describe("nextSeasonName", () => {
  it.each([
    ["Coast League", 2, "Coast League · Season 2"],
    ["Coast League · Season 2", 3, "Coast League · Season 3"],
    ["New Season", 2, "New Season 2"],
    ["Quick Start Season 2", 3, "Quick Start Season 3"],
    ["Coast season 1", 2, "Coast season 2"],
    ["Coast League · Season 9", 10, "Coast League · Season 10"],
  ])("follows %j with season %i: %j", (previous, number, expected) => {
    expect(nextSeasonName(previous, number)).toBe(expected);
  });

  it("keeps a number that belongs to the name", () => {
    expect(nextSeasonName("Summer Season 98", 2)).toBe("Summer Season 98 · Season 2");
    expect(nextSeasonName("Class of 2", 3)).toBe("Class of 2 · Season 3");
  });

  it.each([
    ["The Great Northern Coastal Summer Season", 2, "The Great Northern Coastal Summ Season 2"],
    ["The Very Long Name Of A Coast · Season 9", 10, "The Very Long Name Of A Coas · Season 10"],
    [`${"a".repeat(27)}⚾🏆🏆🏆`, 2, `${"a".repeat(27)}⚾ · Season 2`],
  ])("keeps the word season whole and never halves an emoji: %j", (previous, number, expected) => {
    const name = nextSeasonName(previous, number);
    expect(name).toBe(expected);
  });

  it("shortens a long name so that the number always shows", () => {
    const name = nextSeasonName("The Very Long Name Of A Coastal Ball Club", 2);
    expect(name).toBe("The Very Long Name Of A Coast · Season 2");
    expect(name.length).toBeLessThanOrEqual(SEASON_NAME_MAX_LENGTH);
  });
});
