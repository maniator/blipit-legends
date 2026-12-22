import { describe, expect, it } from "vitest";

import { MASCOT_ID_LENGTH, parseTeamLogo } from "./logos";

describe("parseTeamLogo", () => {
  it("keeps a mascot id and drops everything else", () => {
    expect(parseTeamLogo({ mascot: "fox", picture: "<svg>" })).toEqual({ mascot: "fox" });
  });

  it("keeps an id it doesn't know, which a newer app may have saved", () => {
    expect(parseTeamLogo({ mascot: "narwhal" })).toEqual({ mascot: "narwhal" });
  });

  it.each([
    undefined,
    null,
    "fox",
    {},
    { mascot: 7 },
    { mascot: "" },
    { mascot: "<b>" },
    { mascot: "a".repeat(MASCOT_ID_LENGTH + 1) },
  ])("finds no choice in %j", (value) => {
    expect(parseTeamLogo(value)).toBeUndefined();
  });
});
