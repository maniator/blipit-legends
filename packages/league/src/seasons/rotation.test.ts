/**
 * Unit tests for selectPitchers (AI rotation policy).
 */
import { describe, expect, it } from "vitest";

import { resolveRole } from "./pitcherRole";
import { selectPitchers } from "./rotation";
import type { SeasonPlayerStateRecord } from "./types";

const makeState = (
  playerId: string,
  overrides: Partial<SeasonPlayerStateRecord> = {},
): SeasonPlayerStateRecord => ({
  id: `sps_${playerId}`,
  seasonId: "s_season01",
  seasonTeamId: "st_home",
  playerId,
  pitcherDaysRest: 4,
  pitcherAvailability: 1.0,
  pitcherStartsThisSeason: 0,
  ...overrides,
});

const ROSTER_SNAP = {
  pitchers: [
    { id: "p_sp1", pitchingRole: "SP" },
    { id: "p_sp2", pitchingRole: "SP" },
    { id: "p_rp1", pitchingRole: "RP" },
    { id: "p_rp2", pitchingRole: "RP" },
  ],
};

const BASE = {
  seasonTeamId: "st_home",
  rosterSnapshot: ROSTER_SNAP,
  rulesetVersion: 1,
};

describe("selectPitchers on a team without starters", () => {
  const pitchers = ["p1", "p2", "p3", "p4", "p5", "p6", "p7"].map((id) => ({ id }));

  it("has its first five pitchers take turns", () => {
    const states = pitchers.map(({ id }) => makeState(id));
    const starters = Array.from({ length: 6 }, () => {
      const { startingPitcherId } = selectPitchers({
        ...BASE,
        rosterSnapshot: { pitchers },
        playerStates: states,
      });
      states.find((state) => state.playerId === startingPitcherId)!.pitcherStartsThisSeason++;
      return startingPitcherId;
    });
    expect(starters).toEqual(["p1", "p2", "p3", "p4", "p5", "p1"]);
  });

  it.each([
    { roles: Array(8).fill("SP/RP"), rotation: [0, 1, 2, 3, 4] },
    { roles: Array(8).fill("RP"), rotation: [0, 1, 2, 3, 4] },
    { roles: ["SP/RP", "SP", "RP", "SP/RP", "SP", "SP/RP", "SP/RP"], rotation: [0, 1, 3, 4, 5] },
    { roles: ["SP", "SP", "SP", "SP", "SP", "SP", "SP/RP", "RP"], rotation: [0, 1, 2, 3, 4, 5] },
    { roles: Array(5).fill("SP/RP"), rotation: [0, 1, 2] },
    { roles: Array(2).fill(undefined), rotation: [0, 1] },
  ])("has $rotation of $roles take turns", ({ roles, rotation }) => {
    const snapshot = { pitchers: roles.map((pitchingRole, i) => ({ id: `p${i}`, pitchingRole })) };
    const inTurn = roles.flatMap((_, i) => (resolveRole(`p${i}`, snapshot) === "SP" ? [i] : []));
    expect(inTurn).toEqual(rotation);
  });

  it("leaves a team with one marked starter to that starter", () => {
    const withStarter = pitchers.map((p) => (p.id === "p6" ? { ...p, pitchingRole: "SP" } : p));
    const result = selectPitchers({
      ...BASE,
      rosterSnapshot: { pitchers: withStarter },
      playerStates: pitchers.map(({ id }) => makeState(id)),
    });
    expect(result.startingPitcherId).toBe("p6");
  });
});

describe("selectPitchers — SP selection", () => {
  it("picks SP with fewest starts (cycle order) when all are eligible", () => {
    const states = [
      makeState("p_sp1", { pitcherStartsThisSeason: 5, pitcherAvailability: 1.0 }),
      makeState("p_sp2", { pitcherStartsThisSeason: 3, pitcherAvailability: 1.0 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.startingPitcherId).toBe("p_sp2"); // fewer starts
  });

  it("skips SP with availability below threshold (0.70)", () => {
    const states = [
      makeState("p_sp1", { pitcherAvailability: 0.5, pitcherStartsThisSeason: 1 }),
      makeState("p_sp2", { pitcherAvailability: 1.0, pitcherStartsThisSeason: 2 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.startingPitcherId).toBe("p_sp2"); // sp1 below threshold
  });

  it("falls back to highest-availability SP when ALL are below threshold", () => {
    const states = [
      makeState("p_sp1", { pitcherAvailability: 0.4, pitcherStartsThisSeason: 0 }),
      makeState("p_sp2", { pitcherAvailability: 0.6, pitcherStartsThisSeason: 0 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.startingPitcherId).toBe("p_sp2"); // highest availability
  });

  it("returns null for SP if no SPs are in playerStates", () => {
    const states = [makeState("p_rp1", { pitcherAvailability: 1.0 })];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.startingPitcherId).toBeNull();
  });
});

describe("selectPitchers — RP selection", () => {
  it("picks highest-availability eligible RP", () => {
    const states = [
      makeState("p_rp1", { pitcherAvailability: 0.5 }),
      makeState("p_rp2", { pitcherAvailability: 0.9 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.relieverId).toBe("p_rp2");
  });

  it("returns null relieverId when no RP meets threshold (0.35)", () => {
    const states = [
      makeState("p_rp1", { pitcherAvailability: 0.1 }),
      makeState("p_rp2", { pitcherAvailability: 0.2 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.relieverId).toBeNull();
  });

  it("returns null relieverId when no RP is in playerStates", () => {
    const states = [makeState("p_sp1", { pitcherAvailability: 1.0 })];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.relieverId).toBeNull();
  });
});

describe("selectPitchers — combined", () => {
  it("returns both SP and RP when both are eligible", () => {
    const states = [
      makeState("p_sp1", { pitcherAvailability: 1.0 }),
      makeState("p_rp1", { pitcherAvailability: 0.8 }),
    ];
    const result = selectPitchers({ ...BASE, playerStates: states });
    expect(result.startingPitcherId).toBe("p_sp1");
    expect(result.relieverId).toBe("p_rp1");
  });
});
