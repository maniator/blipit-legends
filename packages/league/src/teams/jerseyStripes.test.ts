import { describe, expect, it } from "vitest";

import { automaticStripes, stripesAt } from "./jerseyStripes";

describe("automaticStripes", () => {
  it.each([
    ["#0b2a5b", "#c8102e", "POM", "pinstripes"],
    ["#0a5c3a", "#e0a526", "FRE", "sleeves"],
    ["#1d1d1f", "#e35205", "OAK", "pinstripes"],
    ["#4b2a7b", "#b9a16b", "RIV", "front"],
    ["#7a2b1d", "#e8d9b5", "TAM", "frontAndSleeves"],
  ])("keeps what clubs in %s, %s and %s have always worn", (primary, secondary, name, stripes) => {
    expect(automaticStripes({ primary, secondary, abbreviation: name })).toBe(stripes);
    expect(automaticStripes({ primary, secondary, abbreviation: name.toLowerCase() })).toBe(
      stripes,
    );
  });
});

describe("stripesAt", () => {
  it("has pinstripes only at home", () => {
    expect(stripesAt("pinstripes", true)).toBe("pinstripes");
    expect(stripesAt("pinstripes", false)).toBe("sleeves");
    expect(stripesAt("none", false)).toBe("none");
  });
});
