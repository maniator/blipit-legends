import { describe, expect, it } from "vitest";

import { makeLogs, makeState } from "@test/testHelpers";

import { handleDecisionsAction } from "./handlers/decisions";
import type { SimulationOutcome } from "./simulationEvents";
import { getSubstitutionRole } from "./substitutionRole";

describe("lineup and on-field substitutions", () => {
  function change(lineupIdx: number, teamIdx: 0 | 1 = 0) {
    const before = makeState({
      atBat: 0,
      lineupOrder: [
        ["a", "b", "c"],
        ["x", "y", "z"],
      ],
      rosterBench: [["bench"], ["reserve"]],
      baseLayout: [1, 0, 1],
      baseRunnerIds: ["b", null, "c"],
      batterIndex: [0, 0],
    });
    const events: SimulationOutcome[] = [];
    const benchPlayerId = before.rosterBench[teamIdx][0];
    const after = handleDecisionsAction(
      before,
      { type: "make_substitution", payload: { teamIdx, kind: "batter", benchPlayerId, lineupIdx } },
      { ...makeLogs(), reportOutcome: (event) => events.push(event) },
    )!;
    const event = events[0];
    if (event.kind !== "substitution") throw new Error("Missing change");
    return { before, after, event, role: getSubstitutionRole(event, before, after) };
  }

  it("replaces just the selected runner on the same occupied bag and in the lineup", () => {
    const { before, after, role, event } = change(2);
    expect(role).toBe("runner");
    expect(before.baseRunnerIds).toEqual(["b", null, "c"]);
    expect(after.baseRunnerIds).toEqual(["b", null, "bench"]);
    expect(after.baseLayout).toEqual(before.baseLayout);
    expect(after.lineupOrder[0]).toEqual(["a", "b", "bench"]);
    expect(after.substitutedOut[0]).toContain("c");
    expect(after.batterIndex).toEqual(before.batterIndex);
    expect(after.score).toEqual(before.score);
    expect(getSubstitutionRole(event, before, before)).toBe("lineup");
  });

  it("separates changes at the plate, on defense and on the mound", () => {
    const { before, after, event, role } = change(0);
    expect(role).toBe("batter");
    expect(after.baseRunnerIds).toEqual(before.baseRunnerIds);
    expect(change(1, 1).role).toBe("defense");
    expect(getSubstitutionRole({ ...event, substitution: "pitcher" }, before, after)).toBe(
      "pitcher",
    );
  });
});
