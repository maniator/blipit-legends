import { describe, expect, it } from "vitest";

import { JERSEY_FRONTS, JERSEY_STRIPES, jerseyFrontOf, parseTeamJersey } from "./jerseys";

describe("parseTeamJersey", () => {
  it("keeps every front and every kind of stripes, and drops everything else", () => {
    for (const front of JERSEY_FRONTS)
      expect(parseTeamJersey({ front, color: "red" })).toEqual({ front });
    for (const stripes of JERSEY_STRIPES) expect(parseTeamJersey({ stripes })).toEqual({ stripes });
    const both = { front: "bigMascot", stripes: "none" };
    expect(parseTeamJersey(both)).toEqual(both);
  });

  it("keeps the good half of a jersey", () => {
    expect(parseTeamJersey({ front: "<b>", stripes: "front" })).toEqual({ stripes: "front" });
  });

  it.each([undefined, null, "hatLogo", {}, { front: 7 }, { stripes: "plaid" }])(
    "finds no choice in %j",
    (value) => expect(parseTeamJersey(value)).toBeUndefined(),
  );
});

describe("jerseyFrontOf", () => {
  it("is the hat logo until something else is picked", () => {
    expect(jerseyFrontOf({})).toBe("hatLogo");
    expect(jerseyFrontOf({ jersey: { stripes: "none" } })).toBe("hatLogo");
    expect(jerseyFrontOf({ jersey: { front: "bigMascot" } })).toBe("bigMascot");
  });

  it("is the short name for a team that took its logo off, unless it picked a front", () => {
    const logo = { hiddenOnUniforms: true } as const;
    expect(jerseyFrontOf({ logo })).toBe("shortName");
    expect(jerseyFrontOf({ logo, jersey: { front: "hatLogo" } })).toBe("hatLogo");
  });
});
