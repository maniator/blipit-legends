import { describe, expect, it } from "vitest";

import {
  ERR_MANAGED_TEAM,
  ERR_PREFIX_HANDPICK,
  ERR_PREFIX_MIXED,
  ERR_PREFIX_SEED,
  validateAllSteps,
  validateWizardState,
  validateWizardStep,
} from "./validateWizardState";
import { makeInitialState, type WizardState } from "./wizardReducer";

describe("validateWizardState", () => {
  it("returns no errors for step 1 (always valid)", () => {
    const state = { ...makeInitialState(), step: 1 as const };
    expect(validateWizardState(state)).toHaveLength(0);
  });

  it("step 2 handpick: errors when fewer than 8 selected", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "handpick" as const,
      selectedTeamIds: ["a", "b"],
    };
    const errors = validateWizardState(state);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toMatch(new RegExp(ERR_PREFIX_HANDPICK));
    // Also verify the error includes the expected count so regressions in the
    // count parameter are caught.
    expect(errors[0]).toMatch(/8/);
    expect(errors[0]).toMatch(/2 selected/);
  });

  it("step 2 handpick: valid when exactly 8 selected", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "handpick" as const,
      selectedTeamIds: ["a", "b", "c", "d", "e", "f", "g", "h"],
    };
    expect(validateWizardState(state)).toHaveLength(0);
  });

  it("step 2 mixed: errors when 0 selected", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "mixed" as const,
      selectedTeamIds: [],
    };
    expect(validateWizardState(state).length).toBeGreaterThan(0);
  });

  it("step 2 mixed: errors when all 8 selected (no autogen slots)", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "mixed" as const,
      selectedTeamIds: ["a", "b", "c", "d", "e", "f", "g", "h"],
    };
    expect(validateWizardState(state).length).toBeGreaterThan(0);
  });

  it("step 2 mixed: valid with 1–6 selected", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "mixed" as const,
      selectedTeamIds: ["a", "b", "c"],
    };
    expect(validateWizardState(state)).toHaveLength(0);
  });

  it("step 2 allAutogen: always valid", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "allAutogen" as const,
      selectedTeamIds: [],
    };
    expect(validateWizardState(state)).toHaveLength(0);
  });

  it("step 5: errors when masterSeed is empty", () => {
    const state = {
      ...makeInitialState(),
      step: 5 as const,
      teamMode: "allAutogen" as const,
      masterSeed: "",
    };
    const errors = validateWizardState(state);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0]).toMatch(new RegExp(ERR_PREFIX_SEED));
  });

  it("step 5: valid when masterSeed is non-empty", () => {
    const state = {
      ...makeInitialState(),
      step: 5 as const,
      teamMode: "allAutogen" as const,
      masterSeed: "abc123",
    };
    expect(validateWizardState(state)).toHaveLength(0);
  });

  it("step 5: errors when masterSeed is whitespace-only", () => {
    const state = { ...makeInitialState(), step: 5 as const, masterSeed: "   " };
    expect(validateWizardState(state).length).toBeGreaterThan(0);
  });
});

describe("validateAllSteps", () => {
  it("returns no errors for a fully valid allAutogen state", () => {
    const state = {
      ...makeInitialState(),
      teamMode: "allAutogen" as const,
      masterSeed: "seed123",
      managedTeam: { kind: "generated" as const, index: 0 },
    };
    expect(validateAllSteps(state)).toHaveLength(0);
  });

  it("returns errors when masterSeed is empty", () => {
    const state = { ...makeInitialState(), masterSeed: "" };
    expect(validateAllSteps(state).length).toBeGreaterThan(0);
  });

  it("returns errors for handpick with wrong count", () => {
    const state = {
      ...makeInitialState(),
      teamMode: "handpick" as const,
      selectedTeamIds: ["a"],
      masterSeed: "seed",
    };
    expect(validateAllSteps(state).length).toBeGreaterThan(0);
  });
});

describe("validateWizardStep", () => {
  it("returns step-2 team selection errors only on team setup step", () => {
    const state = {
      ...makeInitialState(),
      step: 2 as const,
      teamMode: "mixed" as const,
      selectedTeamIds: [],
    };
    const errors = validateWizardStep(state);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(new RegExp(ERR_PREFIX_MIXED));
  });

  it("returns seed error only on seed step", () => {
    const state = {
      ...makeInitialState(),
      step: 5 as const,
      masterSeed: "",
    };
    const errors = validateWizardStep(state);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatch(new RegExp(ERR_PREFIX_SEED));
  });

  it.each(["handpick", "mixed", "allAutogen"] as const)(
    "asks for the managed team on the review step with %s",
    (teamMode) => {
      const state = { ...makeInitialState(), step: 6 as const, teamMode };
      expect(validateWizardStep(state)).toEqual([ERR_MANAGED_TEAM]);
      expect(validateWizardStep({ ...state, managedTeam: { kind: "nobody" } })).toEqual([]);
    },
  );
});

describe("a season of 16 teams", () => {
  const withTeams = (teamMode: WizardState["teamMode"], count: number) =>
    validateWizardState({
      ...makeInitialState(),
      step: 2,
      preset: "standard",
      seasonLength: "standard",
      teamMode,
      selectedTeamIds: Array.from({ length: count }, (_, i) => `ct_${i}`),
    });

  it("asks for 16 of the player's own teams, or 1 to 15 in a mix", () => {
    expect(withTeams("handpick", 8)).toEqual([
      "Handpick mode requires exactly 16 teams (8 selected).",
    ]);
    expect(withTeams("handpick", 16)).toEqual([]);
    expect(withTeams("mixed", 15)).toEqual([]);
    expect(withTeams("mixed", 16)).toEqual([
      "Mixed mode requires 1–15 handpicked teams (16 selected).",
    ]);
  });
});
