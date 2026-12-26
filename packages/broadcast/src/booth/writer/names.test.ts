import { describe, expect, it } from "vitest";

import { spokenTeam } from "./names";

describe("what the booth calls a team", () => {
  it.each([
    ["Pretzel Scooters", "the Scooters", "Pretzel"],
    ["Mesa Moose", "the Moose", "Mesa"],
    ["Boston Red Sox", "the Red Sox", "Boston"],
    ["New York Yankees", "the Yankees", "New York"],
    ["Foxes", "the Foxes", undefined],
  ])("%s", (label, short, city) => {
    expect(spokenTeam(label)).toMatchObject({ short, city, takesPluralVerb: true });
  });

  it("leaves a name it cannot take apart alone", () => {
    expect(spokenTeam("Mesa")).toMatchObject({ short: "Mesa", takesPluralVerb: false });
  });
});
