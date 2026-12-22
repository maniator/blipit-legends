/**
 * Targeted tests for src/context/handlers/setup.ts
 *
 * Verifies that:
 * - non-setup actions return undefined (sentinel)
 * - setTeams with an array payload updates team names
 * - setTeams with an object payload updates teams + optional playerOverrides + lineupOrder
 */

import { reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import { weatherForSeed } from "../ballInPlay";
import { handleSetupAction } from "./setup";

// ---------------------------------------------------------------------------
// Sentinel: non-setup actions return undefined
// ---------------------------------------------------------------------------

describe("handleSetupAction — non-setup actions return undefined", () => {
  it("returns undefined for 'reset'", () => {
    expect(handleSetupAction(makeState(), { type: "reset" })).toBeUndefined();
  });
  it("returns undefined for 'hit'", () => {
    expect(handleSetupAction(makeState(), { type: "hit" })).toBeUndefined();
  });
  it("returns undefined for 'nextInning'", () => {
    expect(handleSetupAction(makeState(), { type: "nextInning" })).toBeUndefined();
  });
  it("returns undefined for unknown action types", () => {
    expect(handleSetupAction(makeState(), { type: "__unknown__" })).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// setTeams — array payload
// ---------------------------------------------------------------------------

describe("handleSetupAction — setTeams (array payload)", () => {
  it("updates team names", () => {
    const state = makeState({ teams: ["A", "B"] });
    const next = handleSetupAction(state, { type: "setTeams", payload: ["Yankees", "Red Sox"] });
    expect(next?.teams).toEqual(["Yankees", "Red Sox"]);
  });

  it("does not change other state fields", () => {
    const state = makeState({ score: [3, 2], outs: 1 });
    const next = handleSetupAction(state, { type: "setTeams", payload: ["X", "Y"] });
    expect(next?.score).toEqual([3, 2]);
    expect(next?.outs).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// setTeams — object payload
// ---------------------------------------------------------------------------

describe("handleSetupAction — setTeams (object payload)", () => {
  it("updates teams from object payload", () => {
    const state = makeState({ teams: ["A", "B"] });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: { teams: ["Cubs", "Sox"] },
    });
    expect(next?.teams).toEqual(["Cubs", "Sox"]);
  });

  it("applies playerOverrides when provided", () => {
    const overrides = [{ pitcher1: { nickname: "Ace" } }, {}] as [
      Record<string, object>,
      Record<string, object>,
    ];
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: { teams: ["A", "B"], playerOverrides: overrides as never },
    });
    expect(next?.playerOverrides).toEqual(overrides);
  });

  it("applies lineupOrder when provided", () => {
    const lineup: [string[], string[]] = [
      ["p1", "p2"],
      ["p3", "p4"],
    ];
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: { teams: ["A", "B"], lineupOrder: lineup },
    });
    expect(next?.lineupOrder).toEqual(lineup);
  });

  it("applies handednessByTeam when provided", () => {
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        handednessByTeam: [{ a1: "L" }, { h1: "R" }],
      },
    });
    expect(next?.handednessByTeam).toEqual([{ a1: "L" }, { h1: "R" }]);
  });

  it("derives handednessByTeam from playerOverrides when explicit map not provided", () => {
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        playerOverrides: [
          { a1: { handedness: "L", nickname: "A" } },
          { h1: { handedness: "R", nickname: "H" } },
        ] as never,
      },
    });
    expect(next?.handednessByTeam).toEqual([{ a1: "L" }, { h1: "R" }]);
  });

  it("omits playerOverrides from result when not provided", () => {
    const originalOverrides = makeState().playerOverrides;
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: { teams: ["A", "B"] },
    });
    // playerOverrides should remain unchanged (not reset)
    expect(next?.playerOverrides).toEqual(originalOverrides);
  });

  it("computes lineupPositions from lineupOrder + playerOverrides positions", () => {
    const state = makeState();
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        lineupOrder: [
          ["p1", "p2"],
          ["p3", "p4"],
        ] as [string[], string[]],
        playerOverrides: [
          { p1: { position: "SS" }, p2: { position: "CF" } },
          { p3: { position: "1B" }, p4: { position: "LF" } },
        ] as never,
      },
    });
    expect(next?.lineupPositions).toEqual([
      ["SS", "CF"],
      ["1B", "LF"],
    ]);
  });

  it("does NOT set lineupPositions when no player has a position (all empty strings)", () => {
    // playerOverrides with no .position would produce all empty strings.
    // The fix: keep state.lineupPositions unchanged so UI falls back to roster lookup.
    const existing: [string[], string[]] = [
      ["SS", "CF"],
      ["1B", "LF"],
    ];
    const state = makeState({ lineupPositions: existing });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        lineupOrder: [
          ["p1", "p2"],
          ["p3", "p4"],
        ] as [string[], string[]],
        // No position fields — all computed positions would be empty strings
        playerOverrides: [{ p1: { nickname: "Alice" } }, { p3: { nickname: "Bob" } }] as never,
      },
    });
    // lineupPositions must NOT have been overwritten with all-empty-string arrays
    expect(next?.lineupPositions).toEqual(existing);
  });

  it("lineupPositions stays [[], []] (initial) when playerOverrides have no positions", () => {
    const state = makeState(); // lineupPositions defaults to [[], []]
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        lineupOrder: [["p1"], ["p2"]] as [string[], string[]],
        playerOverrides: [{}, {}] as never,
      },
    });
    expect(next?.lineupPositions).toEqual([[], []]);
  });

  it("preserves existing lineupPositions when lineupOrder is not provided", () => {
    const state = makeState({
      lineupPositions: [
        ["SS", "CF"],
        ["1B", "LF"],
      ] as [string[], string[]],
    });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: { teams: ["A", "B"] },
    });
    expect(next?.lineupPositions).toEqual([
      ["SS", "CF"],
      ["1B", "LF"],
    ]);
  });
});

// ---------------------------------------------------------------------------
// setTeams — startingPitcherIdx
// ---------------------------------------------------------------------------

describe("handleSetupAction — setTeams (startingPitcherIdx)", () => {
  it("sets activePitcherIdx to the chosen starter when startingPitcherIdx is provided", () => {
    const state = makeState({ activePitcherIdx: [0, 0] });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        rosterPitchers: [
          ["sp1", "rp1", "rp2"],
          ["sp2", "rp3"],
        ],
        startingPitcherIdx: [2, 1],
      },
    });
    expect(next?.activePitcherIdx).toEqual([2, 1]);
  });

  it("clamps out-of-range startingPitcherIdx to 0", () => {
    const state = makeState({ activePitcherIdx: [0, 0] });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        rosterPitchers: [["sp1", "rp1"], ["sp2"]],
        startingPitcherIdx: [99, -1],
      },
    });
    expect(next?.activePitcherIdx).toEqual([0, 0]);
  });

  it("treats null startingPitcherIdx entries as 0", () => {
    const state = makeState({ activePitcherIdx: [0, 0] });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        rosterPitchers: [
          ["sp1", "rp1"],
          ["sp2", "rp2"],
        ],
        startingPitcherIdx: [null, 1],
      },
    });
    expect(next?.activePitcherIdx).toEqual([0, 1]);
  });

  it("ignores startingPitcherIdx when rosterPitchers is not provided", () => {
    const state = makeState({ activePitcherIdx: [0, 0] });
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        startingPitcherIdx: [1, 1],
      },
    });
    // No rosterPitchers provided, so activePitcherIdx stays at state default
    expect(next?.activePitcherIdx).toEqual([0, 0]);
  });
});

// ---------------------------------------------------------------------------
// setTeams — pitcher log initialization correctness
// ---------------------------------------------------------------------------

describe("handleSetupAction — pitcher log initialization", () => {
  it("initializes pitcher log entry using activePitcherIdx (not re-deriving startingIdx)", () => {
    // When rosterPitchers is provided but startingPitcherIdx is omitted, startingIdx must
    // default to 0 (via clamped newActivePitcherIdx), not blow up or use stale state.
    const state = makeState({ activePitcherIdx: [1, 1] }); // stale from previous game
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        rosterPitchers: [
          ["sp1", "rp1"],
          ["sp2", "rp2"],
        ],
        // startingPitcherIdx intentionally omitted → should default to 0
      },
    });
    // activePitcherIdx is reset to [0, 0] since startingPitcherIdx is absent.
    expect(next?.activePitcherIdx).toEqual([0, 0]);
    // The pitcher log entries must use pitcherId from index 0 for both teams.
    const awayLog = next?.pitcherGameLog?.[0] ?? [];
    const homeLog = next?.pitcherGameLog?.[1] ?? [];
    expect(awayLog).toHaveLength(1);
    expect(homeLog).toHaveLength(1);
    expect(awayLog[0].pitcherId).toBe("sp1"); // index 0 of away roster
    expect(homeLog[0].pitcherId).toBe("sp2"); // index 0 of home roster
  });

  it("records correct halfEntered for each team's starting pitcher", () => {
    // Away pitcher (teamIdx=0) pitches in the BOTTOM half (home bats, atBat=1).
    // Home pitcher (teamIdx=1) pitches in the TOP half (away bats, atBat=0).
    // Both must be recorded correctly regardless of state.atBat at setup time.
    const state = makeState({ atBat: 0 as 0 | 1 }); // atBat=0 at game start
    const next = handleSetupAction(state, {
      type: "setTeams",
      payload: {
        teams: ["A", "B"],
        rosterPitchers: [["away_starter"], ["home_starter"]],
      },
    });
    const awayEntry = next?.pitcherGameLog?.[0]?.[0];
    const homeEntry = next?.pitcherGameLog?.[1]?.[0];
    // Away pitcher pitches in the bottom (atBat=1); home pitcher pitches in the top (atBat=0).
    expect(awayEntry?.halfEntered).toBe(1);
    expect(homeEntry?.halfEntered).toBe(0);
  });
});

describe("handleSetupAction — weather", () => {
  it("comes from the game's seed", () => {
    const seed = reinitSeed("abc123");
    const next = handleSetupAction(makeState(), { type: "setTeams", payload: ["A", "B"] });
    const again = handleSetupAction(makeState(), {
      type: "setTeams",
      payload: { teams: ["A", "B"] },
    });
    expect(next?.weather).toEqual(weatherForSeed(seed));
    expect(again?.weather).toEqual(next?.weather);
  });
});
