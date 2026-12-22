import { scorebugView } from "@feat/broadcast/components/scorebugView";
import { describe, expect, it } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { lockScreenText } from "./lockScreenText";

const TEAMS = ["Harbor Kites", "Mesa Foxes"] as const;
const view = scorebugView({
  ...makeMatchupState(),
  score: [4, 3],
  inning: 7,
  atBat: 1,
  outs: 1,
});
const title = "Harbor Kites 4, Mesa Foxes 3";

describe("lockScreenText", () => {
  it("gives the score and where the game is", () => {
    expect(lockScreenText(view, TEAMS, null)).toEqual({
      title,
      detail: "Bottom of the 7th, 1 out",
    });
    const next = { ...view, half: 0 as const, inning: 8, outs: 0 };
    expect(lockScreenText(next, TEAMS, null).detail).toBe("Top of the 8th, 0 outs");
  });

  it("says that a manager decision is waiting", () => {
    const text = lockScreenText(view, TEAMS, { kind: "bunt" });
    expect(text).toEqual({ title, detail: "Your call: bunt?" });
  });

  it("says when the game is over", () => {
    expect(lockScreenText({ ...view, final: true }, TEAMS, null).detail).toBe("Final");
  });
});
