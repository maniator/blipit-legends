import { scheduledTimeOfDay } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { withTimeOfDay } from "./timeOfDay";

describe("withTimeOfDay", () => {
  const league = { seed: "8", setup: { seasonGameId: "sg_1" } };

  it("gives a league game without a time the one on the schedule", () => {
    expect(withTimeOfDay({ inning: 5, timeOfDay: undefined }, league)).toEqual({
      inning: 5,
      timeOfDay: scheduledTimeOfDay("8"),
    });
  });

  it.each(["day", "sunset", "night"] as const)(
    "never plays a league game at another time, also when its save says %s",
    (timeOfDay) => {
      expect(withTimeOfDay({ timeOfDay }, league)).toEqual({ timeOfDay: scheduledTimeOfDay("8") });
    },
  );

  it("leaves an exhibition game as it is", () => {
    const exhibition = { seed: "8", setup: {} };
    expect(withTimeOfDay({ timeOfDay: "sunset" }, exhibition)).toEqual({ timeOfDay: "sunset" });
    expect(withTimeOfDay({}, exhibition)).toEqual({});
  });
});
