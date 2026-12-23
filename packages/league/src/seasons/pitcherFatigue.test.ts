/**
 * Unit tests for computePitcherFatigueUpdates.
 */
import { describe, expect, it } from "vitest";

import { computePitcherFatigueUpdates, restAfterDaysOff } from "./pitcherFatigue";
import type { SeasonPlayerStateRecord } from "./types";

const makePlayerState = (overrides: Partial<SeasonPlayerStateRecord>): SeasonPlayerStateRecord => ({
  id: `sps_${overrides.playerId ?? "default"}`,
  seasonId: "s_season01",
  seasonTeamId: "st_home",
  playerId: "p_default",
  pitcherDaysRest: 3,
  pitcherAvailability: 1.0,
  pitcherStartsThisSeason: 0,
  ...overrides,
});

const BASE_INPUT = {
  seasonId: "s_season01",
  rulesetVersion: 1,
  startingPitcherIds: ["p_sp_home", "p_sp_away"],
  rosterSnapshotBySeasonTeamId: {
    st_home: {
      pitchers: [
        { id: "p_sp_home", pitchingRole: "SP" },
        { id: "p_sp2_home", pitchingRole: "SP" },
        { id: "p_rp_home", pitchingRole: "RP" },
      ],
    },
    st_away: {
      pitchers: [
        { id: "p_sp_away", pitchingRole: "SP" },
        { id: "p_sp2_away", pitchingRole: "SP" },
        { id: "p_rp_away", pitchingRole: "RP" },
      ],
    },
  },
};

describe("computePitcherFatigueUpdates", () => {
  it("SP who appeared gets pitcherDaysRest=0 and availability=0.1 (spRecovery[0])", () => {
    const states = [makePlayerState({ playerId: "p_sp_home", seasonTeamId: "st_home" })];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });

    const patch = patches.find((p) => p.id === "sps_p_sp_home");
    expect(patch?.pitcherDaysRest).toBe(0);
    expect(patch?.pitcherAvailability).toBeCloseTo(0.1);
  });

  it("RP who did NOT appear gets pitcherDaysRest incremented", () => {
    const states = [
      makePlayerState({
        id: "sps_p_rp_home",
        playerId: "p_rp_home",
        seasonTeamId: "st_home",
        pitcherDaysRest: 1,
        pitcherAvailability: 0.8,
      }),
    ];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });

    const patch = patches.find((p) => p.id === "sps_p_rp_home");
    expect(patch?.pitcherDaysRest).toBe(2);
    // rpRecovery[2] = 0.95
    expect(patch?.pitcherAvailability).toBeCloseTo(0.95);
  });

  it("RP with 3+ days rest returns availability 1.0", () => {
    const states = [
      makePlayerState({
        id: "sps_p_rp_away",
        playerId: "p_rp_away",
        seasonTeamId: "st_away",
        pitcherDaysRest: 2,
        pitcherAvailability: 0.95,
      }),
    ];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });

    const patch = patches.find((p) => p.id === "sps_p_rp_away");
    // daysRest was 2, increments to 3 → 1.0
    expect(patch?.pitcherDaysRest).toBe(3);
    expect(patch?.pitcherAvailability).toBeCloseTo(1.0);
  });

  it("SP with 4+ days rest returns availability 1.0 (cap at spRecovery[4])", () => {
    const states = [
      makePlayerState({
        id: "sps_p_sp_bench",
        playerId: "p_sp_bench",
        seasonTeamId: "st_home",
        pitcherDaysRest: 4,
        pitcherAvailability: 1.0,
      }),
    ];
    const snapshots = {
      st_home: {
        pitchers: [
          { id: "p_sp_home", pitchingRole: "SP" },
          { id: "p_rp_home", pitchingRole: "RP" },
          { id: "p_sp_bench", pitchingRole: "SP" },
        ],
      },
    };
    const patches = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      allPlayerStates: states,
      rosterSnapshotBySeasonTeamId: snapshots,
    });

    const patch = patches.find((p) => p.id === "sps_p_sp_bench");
    expect(patch?.pitcherDaysRest).toBe(5);
    // capped at min(5, 4) = 4 → spRecovery[4] = 1.0
    expect(patch?.pitcherAvailability).toBeCloseTo(1.0);
  });

  it("an SP who pitches in relief gets tired without being credited with a start", () => {
    const states = [makePlayerState({ playerId: "p_sp_home", pitcherStartsThisSeason: 2 })];
    const [patch] = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      startingPitcherIds: [],
      reliefPitcherIds: ["p_sp_home"],
      allPlayerStates: states,
    });

    expect(patch).toMatchObject({ pitcherDaysRest: 0, pitcherStartsThisSeason: 2 });
  });

  it("'SP/RP' role is treated as SP for recovery curve", () => {
    const states = [
      makePlayerState({
        id: "sps_p_tworoles",
        playerId: "p_tworoles",
        seasonTeamId: "st_home",
        pitcherDaysRest: 1,
        pitcherAvailability: 0.2,
      }),
    ];
    const snapshots = {
      st_home: { pitchers: [{ id: "p_tworoles", pitchingRole: "SP/RP" }] },
    };
    const patches = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      allPlayerStates: states,
      rosterSnapshotBySeasonTeamId: snapshots,
    });

    const patch = patches.find((p) => p.id === "sps_p_tworoles");
    expect(patch?.pitcherDaysRest).toBe(2);
    // SP recovery curve: spRecovery[2] = 0.4
    expect(patch?.pitcherAvailability).toBeCloseTo(0.4);
  });

  it("returns one patch per input player state", () => {
    const states = [
      makePlayerState({ playerId: "p_sp_home", seasonTeamId: "st_home" }),
      makePlayerState({ playerId: "p_rp_home", seasonTeamId: "st_home", id: "sps_p_rp_home" }),
    ];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });
    expect(patches.length).toBe(2);
  });

  it("SP who pitched has pitcherStartsThisSeason incremented by 1", () => {
    const states = [
      makePlayerState({
        playerId: "p_sp_home",
        seasonTeamId: "st_home",
        pitcherStartsThisSeason: 3,
      }),
    ];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });
    const patch = patches.find((p) => p.id === "sps_p_sp_home");
    expect(patch?.pitcherStartsThisSeason).toBe(4);
  });

  it("RP who pitched does NOT have pitcherStartsThisSeason incremented", () => {
    const states = [
      makePlayerState({
        id: "sps_p_rp_home",
        playerId: "p_rp_home",
        seasonTeamId: "st_home",
        pitcherStartsThisSeason: 0,
      }),
    ];
    // Make the RP the winner's starter for this test.
    const patches = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      reliefPitcherIds: ["p_rp_home"],
      allPlayerStates: states,
    });
    const patch = patches.find((p) => p.id === "sps_p_rp_home");
    expect(patch?.pitcherStartsThisSeason).toBe(0);
  });

  it("SP who did NOT pitch does NOT have pitcherStartsThisSeason incremented", () => {
    const states = [
      makePlayerState({
        playerId: "p_sp_home",
        seasonTeamId: "st_home",
        pitcherStartsThisSeason: 2,
        pitcherDaysRest: 3,
      }),
    ];
    // SP is NOT in the pitched set for this test.
    const patches = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      startingPitcherIds: ["p_someone_else", "p_sp_away"],
      allPlayerStates: states,
    });
    const patch = patches.find((p) => p.id === "sps_p_sp_home");
    expect(patch?.pitcherStartsThisSeason).toBe(2);
  });

  it("RP who pitched on back-to-back days gets availability clamped to rpBackToBackFloor (0.2)", () => {
    // pitcherDaysRest=0 means the RP appeared yesterday; appearing today = back-to-back.
    const states = [
      makePlayerState({
        id: "sps_p_rp_home",
        playerId: "p_rp_home",
        seasonTeamId: "st_home",
        pitcherDaysRest: 0,
        pitcherAvailability: 0.4,
      }),
    ];
    const patches = computePitcherFatigueUpdates({
      ...BASE_INPUT,
      reliefPitcherIds: ["p_rp_home"], // RP appears today too
      allPlayerStates: states,
    });
    const patch = patches.find((p) => p.id === "sps_p_rp_home");
    expect(patch?.pitcherDaysRest).toBe(0);
    // Clamped to rpBackToBackFloor (0.2) — below eligibility threshold but not
    // zero, preserving the recovery trajectory for subsequent games.
    expect(patch?.pitcherAvailability).toBe(0.2);
  });

  it("SP who pitched on back-to-back days (short rest) also gets floor at rpBackToBackFloor (0.2)", () => {
    const states = [
      makePlayerState({
        playerId: "p_sp_home",
        seasonTeamId: "st_home",
        pitcherDaysRest: 0,
        pitcherAvailability: 0.1,
        pitcherStartsThisSeason: 1,
      }),
    ];
    const patches = computePitcherFatigueUpdates({ ...BASE_INPUT, allPlayerStates: states });
    const patch = patches.find((p) => p.id === "sps_p_sp_home");
    expect(patch?.pitcherAvailability).toBe(0.2);
    // Starts still incremented for SPs even on back-to-back (they did start).
    expect(patch?.pitcherStartsThisSeason).toBe(2);
  });
});

describe("restAfterDaysOff", () => {
  const rosterSnapshot = {
    pitchers: [{ id: "sp", pitchingRole: "SP" }, { id: "sp2", pitchingRole: "SP" }, { id: "rp" }],
  };
  const after = (playerId: string, daysOff: number) =>
    restAfterDaysOff({ pitcherDaysRest: 2, pitcherAvailability: 0.4 }, daysOff, {
      playerId,
      rosterSnapshot,
      rulesetVersion: 1,
    });

  it("rests starters and relievers by their own curve", () => {
    expect(after("sp", 1)).toEqual({ pitcherDaysRest: 3, pitcherAvailability: 0.75 });
    expect(after("rp", 1)).toEqual({ pitcherDaysRest: 3, pitcherAvailability: 1 });
  });

  it("changes nothing without a day off", () => {
    expect(after("sp", 0)).toEqual({ pitcherDaysRest: 2, pitcherAvailability: 0.4 });
  });
});
