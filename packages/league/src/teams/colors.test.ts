import { describe, expect, it } from "vitest";

import { parseTeamColors } from "./colors";

const NAVY_RED = { primary: "#0b2a5b", secondary: "#c8102e" };

describe("parseTeamColors", () => {
  it("lowercases valid colors", () => {
    expect(parseTeamColors({ primary: "#0B2A5B", secondary: "#C8102E" })).toEqual(NAVY_RED);
  });

  it.each([
    undefined,
    null,
    "#0b2a5b",
    {},
    { primary: "#0b2a5b" },
    { primary: "red", secondary: "#c8102e" },
    { primary: "#0b2a5b", secondary: "#c8102e;background:url(x)" },
  ])("rejects %j", (value) => {
    expect(parseTeamColors(value)).toBeUndefined();
  });
});
