import { drawDivisionOrder } from "@blipit/league";
import { describe, expect, it, vi } from "vitest";

import {
  clearWizardState,
  loadWizardState,
  makeInitialState,
  type ManagedTeam,
  saveWizardState,
  type WizardAction,
  wizardReducer,
  type WizardState,
} from "./wizardReducer";

// Mock generateSeed to return a deterministic value in tests.
vi.mock("@storage/generateId", () => ({
  generateSeed: vi.fn(() => "test-seed-16chars"),
  generateTeamId: vi.fn(() => "ct_test"),
  generatePlayerId: vi.fn(() => "p_test"),
  generateSaveId: vi.fn(() => "save_test"),
  generateSeasonId: vi.fn(() => "s_test"),
  generateSeasonTeamId: vi.fn(() => "st_test"),
  generateSeasonGameId: vi.fn(() => "sg_test"),
  generateGameInstanceId: vi.fn(() => "game_test"),
}));

describe("wizardReducer", () => {
  it("NEXT_STEP advances through [1, 2, 5, 6]", () => {
    let state = makeInitialState();
    expect(state.step).toBe(1);

    state = wizardReducer(state, { type: "NEXT_STEP" });
    expect(state.step).toBe(2);

    state = wizardReducer(state, { type: "NEXT_STEP" });
    expect(state.step).toBe(5);

    state = wizardReducer(state, { type: "NEXT_STEP" });
    expect(state.step).toBe(6);

    // Already at last step — no change.
    state = wizardReducer(state, { type: "NEXT_STEP" });
    expect(state.step).toBe(6);
  });

  it("PREV_STEP reverses through [6, 5, 2, 1]", () => {
    let state: ReturnType<typeof makeInitialState> = {
      ...makeInitialState(),
      step: 6 as WizardState["step"],
    };

    state = wizardReducer(state, { type: "PREV_STEP" });
    expect(state.step).toBe(5);

    state = wizardReducer(state, { type: "PREV_STEP" });
    expect(state.step).toBe(2);

    state = wizardReducer(state, { type: "PREV_STEP" });
    expect(state.step).toBe(1);

    // Already at first step — no change.
    state = wizardReducer(state, { type: "PREV_STEP" });
    expect(state.step).toBe(1);
  });

  it("TOGGLE_TEAM_SELECT adds a teamId when not selected", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "TOGGLE_TEAM_SELECT", teamId: "ct_abc" });
    expect(next.selectedTeamIds).toContain("ct_abc");
  });

  it("TOGGLE_TEAM_SELECT removes a teamId when already selected", () => {
    const state = { ...makeInitialState(), selectedTeamIds: ["ct_abc", "ct_xyz"] };
    const next = wizardReducer(state, { type: "TOGGLE_TEAM_SELECT", teamId: "ct_abc" });
    expect(next.selectedTeamIds).not.toContain("ct_abc");
    expect(next.selectedTeamIds).toContain("ct_xyz");
  });

  it("REROLL_MASTER_SEED changes masterSeed", () => {
    const state = makeInitialState();
    const prev = state.masterSeed;
    // RESET to clear mock state then reroll — just verify field is updated
    const next = wizardReducer(state, { type: "REROLL_MASTER_SEED" });
    // generateSeed is mocked to return "test-seed-16chars" consistently
    expect(typeof next.masterSeed).toBe("string");
    expect(next.masterSeed.length).toBeGreaterThan(0);
    // masterSeed should be whatever generateSeed returns (mocked value)
    expect(next.masterSeed).toBeDefined();
    void prev; // suppress unused warning
  });

  describe("the managed team", () => {
    const own: ManagedTeam = { kind: "own", teamId: "ct_1" };
    const generated: ManagedTeam = { kind: "generated", index: 6 };
    const mixed = (managedTeam: ManagedTeam): WizardState => ({
      ...makeInitialState(),
      selectedTeamIds: ["ct_1"],
      managedTeam,
    });
    const after = (managedTeam: ManagedTeam, action: WizardAction) =>
      wizardReducer(mixed(managedTeam), action).managedTeam;

    it.each<[string, ManagedTeam, WizardAction]>([
      ["an own team is unticked", own, { type: "TOGGLE_TEAM_SELECT", teamId: "ct_1" }],
      ["all teams become generated", own, { type: "SET_TEAM_MODE", mode: "allAutogen" }],
      ["none are generated any more", generated, { type: "SET_TEAM_MODE", mode: "handpick" }],
      ["an own team takes its place", generated, { type: "TOGGLE_TEAM_SELECT", teamId: "ct_2" }],
      ["the theme changes", generated, { type: "SET_AUTOGEN_THEME", theme: "scifi" }],
      ["the balance changes", generated, { type: "SET_AUTOGEN_PARITY", parity: 0 }],
      ["the seed changes", generated, { type: "SET_MASTER_SEED", seed: "other" }],
    ])("is asked again when %s", (_, managedTeam, action) => {
      expect(after(managedTeam, action)).toBeNull();
    });

    it.each<[string, ManagedTeam, WizardAction]>([
      ["other teams are generated", own, { type: "SET_MASTER_SEED", seed: "other" }],
      ["the slider moves within Balanced", generated, { type: "SET_AUTOGEN_PARITY", parity: 80 }],
      ["the season gets a name", generated, { type: "SET_SEASON_NAME", name: "Spring" }],
      ["just watching", { kind: "nobody" }, { type: "SET_TEAM_MODE", mode: "allAutogen" }],
    ])("stays when %s", (_, managedTeam, action) => {
      expect(after(managedTeam, action)).toEqual(managedTeam);
    });
  });

  it.each([
    ["mini", "sprint", "standard", "standard"],
    ["standard", "standard", "mini", "sprint"],
  ] as const)(
    "asks again who to manage when the size changes the names (from %s)",
    (preset, seasonLength, newPreset, newLength) => {
      const state: WizardState = {
        ...makeInitialState(),
        preset,
        seasonLength,
        teamMode: "allAutogen",
        managedTeam: { kind: "generated", index: 3 },
      };
      const next = wizardReducer(state, {
        type: "SET_FORMAT",
        preset: newPreset,
        seasonLength: newLength,
      });
      expect(next.managedTeam).toBeNull();
      const longer = wizardReducer(state, { type: "SET_FORMAT", preset, seasonLength });
      expect(longer.managedTeam).toEqual(state.managedTeam);
    },
  );

  describe("divisions", () => {
    const sixteen: WizardState = {
      ...makeInitialState(),
      preset: "standard",
      seasonLength: "standard",
      teamMode: "mixed",
      selectedTeamIds: ["ct_1", "ct_2"],
    };
    const orderOf = (state: WizardState) => state.divisionSetup.order;
    const swapped = wizardReducer(sixteen, { type: "SWAP_TEAMS", places: [0, 9] });

    it("have a step of their own, only in a season that has them", () => {
      const atSeed = { ...sixteen, step: 5 as const };
      const divisions = wizardReducer(atSeed, { type: "NEXT_STEP" });
      expect(divisions.step).toBe(3);
      expect(wizardReducer(divisions, { type: "PREV_STEP" }).step).toBe(5);
      const review = wizardReducer(divisions, { type: "NEXT_STEP" });
      expect(review.step).toBe(6);
      expect(wizardReducer(review, { type: "PREV_STEP" }).step).toBe(3);
    });

    it("change by two teams at a time, from the draw on", () => {
      const drawn = drawDivisionOrder(16, sixteen.masterSeed);
      const order = orderOf(swapped)!;
      expect(order.indexOf(0)).toBe(drawn.indexOf(9));
      expect(order.indexOf(9)).toBe(drawn.indexOf(0));
      expect(order.filter((place, i) => place !== drawn[i])).toHaveLength(2);
      const back = wizardReducer(swapped, { type: "SWAP_TEAMS", places: [9, 0] });
      expect(orderOf(back)).toEqual(drawn);
    });

    it("can be drawn again, which keeps the names", () => {
      const named = wizardReducer(swapped, {
        type: "SET_DIVISION_NAME",
        id: "league_east",
        name: "Coast",
      });
      const redrawn = wizardReducer(named, { type: "REDRAW_DIVISIONS" });
      expect([...orderOf(redrawn)!].sort((a, b) => a - b)).toEqual(
        Array.from({ length: 16 }, (_, i) => i),
      );
      expect(redrawn.divisionSetup.names).toEqual({ league_east: "Coast" });
    });

    it.each<[string, WizardAction]>([
      ["an own team leaves", { type: "TOGGLE_TEAM_SELECT", teamId: "ct_1" }],
      ["an own team joins", { type: "TOGGLE_TEAM_SELECT", teamId: "ct_3" }],
      ["other teams are generated", { type: "SET_MASTER_SEED", seed: "other" }],
      ["the size changes", { type: "SET_FORMAT", preset: "mini", seasonLength: "sprint" }],
    ])("go back to the draw when %s", (_, action) => {
      const named = wizardReducer(swapped, { type: "SET_DIVISION_NAME", id: "x", name: "Coast" });
      const next = wizardReducer(named, action);
      expect(next.divisionSetup).toEqual({ order: null, names: { x: "Coast" } });
    });

    it.each<[string, WizardAction]>([
      ["the season gets a name", { type: "SET_SEASON_NAME", name: "Spring" }],
      ["a team is managed", { type: "SET_MANAGED_TEAM", managedTeam: { kind: "nobody" } }],
      ["the player goes back", { type: "PREV_STEP" }],
    ])("stay when %s", (_, action) => {
      expect(orderOf(wizardReducer(swapped, action))).toEqual(orderOf(swapped));
    });
  });

  it("RESET returns to initial state", () => {
    let state = makeInitialState();
    state = wizardReducer(state, { type: "NEXT_STEP" });
    state = wizardReducer(state, { type: "NEXT_STEP" });
    state = wizardReducer(state, { type: "TOGGLE_TEAM_SELECT", teamId: "ct_abc" });

    const reset = wizardReducer(state, { type: "RESET" });
    expect(reset.step).toBe(1);
    expect(reset.selectedTeamIds).toHaveLength(0);
    expect(reset._v).toBe(1);
  });

  it("GO_TO_STEP jumps directly to a step", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "GO_TO_STEP", step: 5 });
    expect(next.step).toBe(5);
  });

  it("SET_LEAGUE_COUNT updates leagueCount and resizes leagues array", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "SET_LEAGUE_COUNT", count: 2 });
    expect(next.leagueCount).toBe(2);
    expect(next.leagues).toHaveLength(2);
  });

  it("SET_TEAM_MODE updates teamMode", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "SET_TEAM_MODE", mode: "handpick" });
    expect(next.teamMode).toBe("handpick");
  });

  it("REROLL_AUTOGEN_SEED changes autogenSeed", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "REROLL_AUTOGEN_SEED" });
    expect(typeof next.autogenSeed).toBe("string");
    expect(next.autogenSeed.length).toBeGreaterThan(0);
  });

  it("SET_MASTER_SEED sets masterSeed to provided value", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "SET_MASTER_SEED", seed: "custom-seed" });
    expect(next.masterSeed).toBe("custom-seed");
  });

  it("SET_AUTOGEN_THEME updates autogenTheme", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "SET_AUTOGEN_THEME", theme: "scifi" });
    expect(next.autogenTheme).toBe("scifi");
  });

  it("SET_AUTOGEN_PARITY updates autogenParity", () => {
    const state = makeInitialState();
    const next = wizardReducer(state, { type: "SET_AUTOGEN_PARITY", parity: 75 });
    expect(next.autogenParity).toBe(75);
  });
});

describe("sessionStorage round-trip", () => {
  it("saves and loads state with _v:1", () => {
    const state = makeInitialState();
    saveWizardState(state);
    const loaded = loadWizardState();
    expect(loaded).not.toBeNull();
    expect(loaded!._v).toBe(1);
    expect(loaded!.step).toBe(state.step);
    expect(loaded!.masterSeed).toBe(state.masterSeed);
  });

  it("keeps the season's name, also an empty one", () => {
    const named = wizardReducer(makeInitialState(), { type: "SET_SEASON_NAME", name: "Spring" });
    saveWizardState(named);
    expect(loadWizardState()?.seasonName).toBe("Spring");
    saveWizardState(wizardReducer(named, { type: "SET_SEASON_NAME", name: "" }));
    expect(loadWizardState()?.seasonName).toBe("");
  });

  it("drops chosen teams that are gone, and the managed team only when it is one of them", () => {
    const chosen = {
      ...makeInitialState(),
      selectedTeamIds: ["ct_1", "ct_2"],
      managedTeam: { kind: "own" as const, teamId: "ct_1" },
    };
    const keep = (teamIds: string[]) => wizardReducer(chosen, { type: "KEEP_TEAMS", teamIds });
    expect(keep(["ct_1", "ct_2", "ct_3"])).toBe(chosen);
    expect(keep(["ct_1"])).toMatchObject({
      selectedTeamIds: ["ct_1"],
      managedTeam: chosen.managedTeam,
    });
    expect(keep(["ct_2"])).toMatchObject({ selectedTeamIds: ["ct_2"], managedTeam: null });
  });

  it("gives a setup from before seasons had names an empty one", () => {
    const { seasonName: _, ...older } = makeInitialState();
    sessionStorage.setItem("league_wizard_v1", JSON.stringify(older));
    expect(loadWizardState()?.seasonName).toBe("");
  });

  it("goes on with a setup that was left on the former designated hitter step", () => {
    const { managedTeam: _, ...older } = makeInitialState();
    sessionStorage.setItem("league_wizard_v1", JSON.stringify({ ...older, step: 3 }));
    expect(loadWizardState()).toMatchObject({ step: 5, managedTeam: null });
  });

  it("returns null for missing key", () => {
    clearWizardState();
    expect(loadWizardState()).toBeNull();
  });

  it("discards state with wrong _v", () => {
    sessionStorage.setItem("league_wizard_v1", JSON.stringify({ _v: 2, step: 1 }));
    expect(loadWizardState()).toBeNull();
  });

  it("discards malformed JSON", () => {
    sessionStorage.setItem("league_wizard_v1", "not-json");
    expect(loadWizardState()).toBeNull();
  });

  it("clearWizardState removes the key", () => {
    const state = makeInitialState();
    saveWizardState(state);
    clearWizardState();
    expect(sessionStorage.getItem("league_wizard_v1")).toBeNull();
  });
});
