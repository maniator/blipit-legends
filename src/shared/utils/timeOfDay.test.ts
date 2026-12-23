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

  it("leaves a game with a time, and an exhibition game, as they are", () => {
    expect(withTimeOfDay({ timeOfDay: "sunset" }, league)).toEqual({ timeOfDay: "sunset" });
    expect(withTimeOfDay({}, { seed: "8", setup: {} })).toEqual({});
  });
});
