import { scorebugView } from "@feat/broadcast/components/scorebugView";
import { teamLooks } from "@feat/broadcast/renderer/scene/teamLooks";
import { describe, expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { lockScreenText } from "./lockScreenText";

const TEAMS = ["Harbor Kites", "Mesa Foxes"] as [string, string];
const view = scorebugView({
  ...makeMatchupState(),
  score: [4, 3],
  inning: 7,
  atBat: 1,
  outs: 1,
});
const title = "Kites 4, Foxes 3";
const looks = teamLooks({ teams: ["a", "b"], teamLabels: TEAMS });

describe("lockScreenText", () => {
  it("gives the score and where the game is", () => {
    expect(lockScreenText(view, TEAMS, looks, null)).toEqual({
      title,
      detail: "Bottom of the 7th, 1 out",
    });
    const next = { ...view, half: 0 as const, inning: 8, outs: 0 };
    expect(lockScreenText(next, TEAMS, looks, null).detail).toBe("Top of the 8th, 0 outs");
  });

  it.each([
    ["Lakewood Legends", "Riverside Rockets", "Legends 4, Rockets 3"],
    ["Arizona Diamondbacks", "Riverside Rockets", "ARI 4, RIV 3"],
    ["Mesa Foxes", "Harbor Foxes", "MES 4, HAR 3"],
    ["Dallas Scorpions", "Dallas Stallions", "Scorpions 4, Stallions 3"],
    ["Mesa Foxes", "Mesquite Foxes", "Mesa Foxes 4, Mesquite Foxes 3"],
  ])("keeps both scores in sight (%s, %s)", (away, home, expected) => {
    const names: [string, string] = [away, home];
    const worn = teamLooks({ teams: ["a", "b"], teamLabels: names });
    expect(lockScreenText(view, names, worn, null).title).toBe(expected);
  });

  it("says that a manager decision is waiting", () => {
    const text = lockScreenText(view, TEAMS, looks, { kind: "bunt" });
    expect(text).toEqual({ title, detail: "Your call: bunt?" });
  });

  it("says when the game is over", () => {
    expect(lockScreenText({ ...view, final: true }, TEAMS, looks, null).detail).toBe("Final");
  });
});
