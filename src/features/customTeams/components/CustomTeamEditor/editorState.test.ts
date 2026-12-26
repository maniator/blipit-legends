import { playerLooks } from "@blipit/league";
import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

import { generatePlayerId } from "@storage/generateId";
import type { TeamWithRoster } from "@storage/types";

import { makeBlankPitcher } from "./blankPlayers";
import {
  type EditorPitcherPlayer,
  editorReducer,
  editorStateToCreateInput,
  initEditorState,
  listEditorProblems,
  validateEditorState,
} from "./editorState";

const makePlayer = (name = "Tom Adams", position = "C") => ({
  id: generatePlayerId(),
  name,
  position,
  role: "batter" as const,
  handedness: "R" as const,
  contact: 45,
  power: 45,
  speed: 45,
});

const validState = () =>
  initEditorState(undefined) as ReturnType<typeof initEditorState> & {
    name: string;
    lineup: ReturnType<typeof makePlayer>[];
  };

/** Nothing but the pitcher that every team needs. */
const withPitcher = () => ({
  ...initEditorState(),
  pitchers: [{ ...makeBlankPitcher("SP"), name: "Ace" }],
});

describe("initEditorState", () => {
  it("starts with empty fields for create mode", () => {
    const state = initEditorState();
    expect(state.name).toBe("");
    expect(state.lineup).toHaveLength(0);
    expect(state.error).toBe("");
  });

  it("pre-fills from an existing team doc", () => {
    const team = {
      id: "t1",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
      name: "Eagles",
      nameLowercase: "eagles",
      city: "Austin",
      roster: {
        schemaVersion: 1,
        lineup: [
          {
            id: "p1",
            name: "Jake Jones",
            role: "batter" as const,
            position: "C",
            handedness: "R" as const,
            batting: { contact: 70, power: 65, speed: 55, stamina: 50 },
          },
        ],
        bench: [],
        pitchers: [],
      },
      metadata: { archived: false },
    };
    const state = initEditorState(team);
    expect(state.name).toBe("Eagles");
    expect(state.city).toBe("Austin");
    expect(state.lineup[0].name).toBe("Jake Jones");
    expect(state.lineup[0].contact).toBe(70);
  });

  it("loads position and handedness from an existing team doc", () => {
    const team = {
      id: "ct_pos",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
      name: "Rockets",
      nameLowercase: "rockets",
      roster: {
        schemaVersion: 1,
        lineup: [
          {
            id: "p1",
            name: "Sam Scott",
            role: "batter" as const,
            batting: { contact: 65, power: 60, speed: 70, stamina: 50 },
            position: "SS",
            handedness: "L" as const,
            throwingHand: "R" as const,
          },
        ],
        bench: [],
        pitchers: [],
      },
      metadata: { archived: false },
    };
    const state = initEditorState(team);
    expect(state.lineup[0].position).toBe("SS");
    expect(state.lineup[0].handedness).toBe("L");
    expect(state.lineup[0].throwingHand).toBe("R");
    expect(editorStateToCreateInput(state).roster.lineup[0]).toMatchObject({
      handedness: "L",
      throwingHand: "R",
    });
  });

  it("defaults to empty position and R handedness for legacy docs missing those fields", () => {
    const team = {
      id: "ct_legacy",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
      name: "Old Team",
      nameLowercase: "old team",
      roster: {
        schemaVersion: 1,
        lineup: [
          {
            id: "p1",
            name: "Ray Reed",
            role: "batter" as const,
            batting: { contact: 60, power: 60, speed: 60, stamina: 50 },
            // no position or handedness
          },
        ],
        bench: [],
        pitchers: [],
      },
      metadata: { archived: false },
    };
    const state = initEditorState(team as unknown as Parameters<typeof initEditorState>[0]);
    expect(state.lineup[0].position).toBe("");
    expect(state.lineup[0].handedness).toBe("R");
  });

  it("defaults pitcher stats when legacy pitcher doc is missing pitching block", () => {
    const team = {
      id: "ct_legacy_pitcher",
      schemaVersion: 1,
      createdAt: "2024-01-01T00:00:00Z",
      updatedAt: "2024-01-01T00:00:00Z",
      name: "Legacy Pitchers",
      nameLowercase: "legacy pitchers",
      roster: {
        schemaVersion: 1,
        lineup: [],
        bench: [],
        pitchers: [
          {
            id: "p_missing_pitching",
            name: "No Pitch Block",
            role: "pitcher" as const,
            position: "P",
            handedness: "R" as const,
          },
        ],
      },
      metadata: { archived: false },
    };
    const state = initEditorState(team as unknown as Parameters<typeof initEditorState>[0]);
    expect(state.pitchers[0].velocity).toBe(60);
    expect(state.pitchers[0].control).toBe(60);
    expect(state.pitchers[0].movement).toBe(60);
    expect(state.pitchers[0].stamina).toBe(60);
  });
});

describe("validateEditorState", () => {
  it("requires team name", () => {
    const state = initEditorState();
    expect(validateEditorState(state)).toContain("Team name");
  });

  it("requires abbreviation when name is set", () => {
    const state = { ...withPitcher(), name: "Eagles", abbreviation: "" };
    expect(validateEditorState(state)).toContain("Short name");
  });

  it("rejects abbreviation shorter than 2 chars", () => {
    const state = { ...withPitcher(), name: "Eagles", abbreviation: "E" };
    expect(validateEditorState(state)).toContain("2–3");
  });

  it("rejects abbreviation longer than 3 chars", () => {
    const state = { ...withPitcher(), name: "Eagles", abbreviation: "EAGL" };
    expect(validateEditorState(state)).toContain("2–3");
  });

  it("accepts 2-char abbreviation", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EA",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
    };
    expect(validateEditorState(state)).toBe("");
  });

  it("requires at least 1 lineup player", () => {
    const state = { ...withPitcher(), name: "Eagles", abbreviation: "EAG" };
    expect(validateEditorState(state)).toContain("lineup");
  });

  it("requires player names", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [{ ...makePlayer(""), contact: 45, power: 45, speed: 45 }],
    };
    expect(validateEditorState(state)).toContain("name");
  });

  it("returns empty string for a valid state with all required positions", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
    };
    expect(validateEditorState(state)).toBe("");
  });

  it("blocks save when a required field position is missing from lineup and bench", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      // Has all positions except SS
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "LF"),
        makePlayer("P6", "CF"),
        makePlayer("P7", "RF"),
        makePlayer("P8", "DH"),
      ],
    };
    const err = validateEditorState(state);
    expect(err).toBeTruthy();
    expect(err).toContain("Shortstop");
  });

  it("reports all missing positions when multiple are absent", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [makePlayer("P1", "C"), makePlayer("P2", "1B")],
    };
    const err = validateEditorState(state);
    for (const name of ["Second Base", "Third Base", "Shortstop"]) expect(err).toContain(name);
    for (const name of ["Left Field", "Center Field", "Right Field"]) expect(err).toContain(name);
  });

  it("valid state with full lineup and extra bench players passes", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
      bench: [makePlayer("Bench", "RF")],
    };
    expect(validateEditorState(state)).toBe("");
  });

  it("rejects duplicate position in starting lineup", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      // Two catchers, no DH
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "C"),
        makePlayer("P3", "1B"),
        makePlayer("P4", "2B"),
        makePlayer("P5", "3B"),
        makePlayer("P6", "SS"),
        makePlayer("P7", "LF"),
        makePlayer("P8", "CF"),
        makePlayer("P9", "RF"),
      ],
    };
    const err = validateEditorState(state);
    expect(err).toBeTruthy();
    expect(err).toContain("Catcher");
    expect(err).toContain("taken twice");
  });

  it("reports all duplicate positions when multiple are duplicated in lineup", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "C"),
        makePlayer("P3", "SS"),
        makePlayer("P4", "SS"),
        makePlayer("P5", "1B"),
        makePlayer("P6", "2B"),
        makePlayer("P7", "3B"),
        makePlayer("P8", "LF"),
        makePlayer("P9", "CF"),
      ],
    };
    expect(listEditorProblems(state)).toEqual([
      { part: "players", playerId: state.lineup[1].id, text: "Catcher is taken twice: P1 and P2." },
      {
        part: "players",
        playerId: state.lineup[3].id,
        text: "Shortstop is taken twice: P3 and P4.",
      },
      { part: "players", text: "Nobody in the lineup plays Right Field, DH." },
    ]);
  });

  it("rejects starting lineup missing a required position", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      // Full 9 players but CF replaced by a second RF (no CF)
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "RF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
    };
    const err = validateEditorState(state);
    expect(err).toBeTruthy();
    // Right field is taken twice, which comes first
    expect(err).toContain("Right Field");
  });

  it("reports missing positions when lineup has no duplicates but is missing positions", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      // 9 players but DH slot replaced by an extra C (duplicate) is handled above;
      // here we have 8 unique valid positions (no DH)
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
      ],
    };
    const err = validateEditorState(state);
    expect(err).toBeTruthy();
    expect(err).toContain("DH");
    expect(err).toContain("Nobody in the lineup plays");
  });

  it("hitter within cap passes validation", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
    };
    expect(validateEditorState(state)).toBe("");
  });

  it("hitter over hitter cap is rejected with clear message", () => {
    const overCapPlayer = { ...makePlayer("Big Hitter", "C"), contact: 60, power: 60, speed: 60 };
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        overCapPlayer,
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
    };
    const err = validateEditorState(state);
    expect(err).toContain("Big Hitter");
    expect(err).toContain("/ 180");
  });

  it("pitcher within pitcher cap passes validation", () => {
    const pitcher = {
      ...makePlayer("Good Pitcher"),
      role: "pitcher" as const,
      velocity: 50,
      control: 55,
      movement: 50,
    };
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
      pitchers: [pitcher],
    };
    expect(validateEditorState(state)).toBe("");
  });

  it("pitcher over pitcher cap is rejected with clear message", () => {
    const overCapPitcher = {
      ...makePlayer("Fire Pitcher"),
      role: "pitcher" as const,
      velocity: 70,
      control: 70,
      movement: 70,
    };
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        makePlayer("P1", "C"),
        makePlayer("P2", "1B"),
        makePlayer("P3", "2B"),
        makePlayer("P4", "3B"),
        makePlayer("P5", "SS"),
        makePlayer("P6", "LF"),
        makePlayer("P7", "CF"),
        makePlayer("P8", "RF"),
        makePlayer("P9", "DH"),
      ],
      pitchers: [overCapPitcher],
    };
    const err = validateEditorState(state);
    expect(err).toContain("Fire Pitcher");
    expect(err).toContain("210");
    expect(err).toContain("160");
  });
});

describe("editorReducer", () => {
  it("SET_FIELD updates name and clears error", () => {
    const state = { ...initEditorState(), error: "old error" };
    const next = editorReducer(state, { type: "SET_FIELD", field: "name", value: "Eagles" });
    expect(next.name).toBe("Eagles");
    expect(next.error).toBe("");
  });

  it("ADD_PLAYER appends to lineup", () => {
    const state = initEditorState();
    const player = makePlayer("Jake");
    const next = editorReducer(state, { type: "ADD_PLAYER", section: "lineup", player });
    expect(next.lineup).toHaveLength(1);
    expect(next.lineup[0].name).toBe("Jake");
  });

  it("REMOVE_PLAYER removes by index", () => {
    const p1 = makePlayer("A");
    const p2 = makePlayer("B");
    const state = { ...initEditorState(), lineup: [p1, p2] };
    const next = editorReducer(state, { type: "REMOVE_PLAYER", section: "lineup", index: 0 });
    expect(next.lineup).toHaveLength(1);
    expect(next.lineup[0].name).toBe("B");
  });

  it("MOVE_UP swaps player with predecessor", () => {
    const p1 = makePlayer("A");
    const p2 = makePlayer("B");
    const state = { ...initEditorState(), lineup: [p1, p2] };
    const next = editorReducer(state, { type: "MOVE_UP", section: "lineup", index: 1 });
    expect(next.lineup[0].name).toBe("B");
    expect(next.lineup[1].name).toBe("A");
  });

  it("MOVE_DOWN swaps player with successor", () => {
    const p1 = makePlayer("A");
    const p2 = makePlayer("B");
    const state = { ...initEditorState(), lineup: [p1, p2] };
    const next = editorReducer(state, { type: "MOVE_DOWN", section: "lineup", index: 0 });
    expect(next.lineup[0].name).toBe("B");
    expect(next.lineup[1].name).toBe("A");
  });

  it("MOVE_UP at index 0 is a no-op", () => {
    const p1 = makePlayer("A");
    const state = { ...initEditorState(), lineup: [p1] };
    const next = editorReducer(state, { type: "MOVE_UP", section: "lineup", index: 0 });
    expect(next.lineup[0].name).toBe("A");
  });

  it("REORDER reorders lineup by ordered IDs", () => {
    const p1 = makePlayer("A");
    const p2 = makePlayer("B");
    const p3 = makePlayer("C");
    const state = { ...initEditorState(), lineup: [p1, p2, p3] };
    const next = editorReducer(state, {
      type: "REORDER",
      section: "lineup",
      orderedIds: [p3.id, p1.id, p2.id],
    });
    expect(next.lineup.map((p) => p.name)).toEqual(["C", "A", "B"]);
  });
});

describe("editorStateToCreateInput", () => {
  it("maps editor state to CreateCustomTeamInput", () => {
    const player = makePlayer("Tom Adams");
    const state = {
      ...initEditorState(),
      name: "  Eagles  ",
      city: "Austin",
      nickname: "Birds",
      lineup: [player],
      bench: [],
      pitchers: [],
    };
    const input = editorStateToCreateInput(state);
    expect(input.name).toBe("Eagles");
    expect(input.city).toBe("Austin");
    expect(input.roster.lineup[0].name).toBe("Tom Adams");
    expect(input.roster.lineup[0].role).toBe("batter");
  });

  it("uppercases abbreviation in output", () => {
    const player = makePlayer("Tom Adams");
    const state = {
      ...initEditorState(),
      name: "Eagles",
      abbreviation: "eag",
      lineup: [player],
    };
    const input = editorStateToCreateInput(state);
    expect(input.abbreviation).toBe("EAG");
  });

  it("maps pitcher with pitching stats to CreateCustomTeamInput", () => {
    const pitcher = {
      ...makePlayer("Ace Pitcher"),
      role: "pitcher" as const,
      velocity: 88,
      control: 70,
      movement: 65,
    };
    const state = {
      ...initEditorState(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [makePlayer()],
      pitchers: [pitcher],
    };
    const input = editorStateToCreateInput(state);
    const p = input.roster.pitchers![0];
    expect(p.role).toBe("pitcher");
    expect(p.pitching?.velocity).toBe(88);
    expect(p.pitching?.control).toBe(70);
    expect(p.pitching?.movement).toBe(65);
  });

  it("throws when pitcher is missing pitching stats", () => {
    // Cast to simulate a pitcher slot populated with an object missing pitching stats at runtime.
    const benchPitcher = {
      ...makePlayer("No-stats Pitcher"),
      role: "pitcher",
    } as unknown as import("./editorState").EditorPitcherPlayer;
    const state = {
      ...initEditorState(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [makePlayer()],
      pitchers: [benchPitcher],
    };
    expect(() => editorStateToCreateInput(state)).toThrow("Pitcher is missing pitching stats.");
  });

  it("restricts pitcher position to SP or RP (never SP/RP) so the position select stays valid", () => {
    // A swingman pitcher (no explicit position/pitchingRole) previously produced
    // position: "SP/RP" which is not a valid PITCHER_POSITION_OPTIONS value.
    const swingman = {
      id: generatePlayerId(),
      name: "Swing Man",
      role: "pitcher" as const,
      position: "",
      handedness: "R" as const,
      velocity: 80,
      control: 70,
      movement: 65,
      // no pitchingRole set — previously defaulted normalizedPitchingRole to "SP/RP"
    };
    const state = {
      ...initEditorState(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [makePlayer()],
      pitchers: [swingman],
    };
    const input = editorStateToCreateInput(state);
    const p = input.roster.pitchers![0];
    // position must be "SP" or "RP" — never "SP/RP"
    expect(p.position).toBe("SP");
    // pitchingRole carries the eligibility value
    expect(p.pitchingRole).toBe("SP/RP");
  });

  it("keeps explicit SP/RP pitcher position as-is when trimmedPosition is SP or RP", () => {
    const spPitcher = {
      id: generatePlayerId(),
      name: "Starter",
      role: "pitcher" as const,
      position: "SP",
      handedness: "L" as const,
      velocity: 85,
      control: 72,
      movement: 68,
    };
    const state = {
      ...initEditorState(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [makePlayer()],
      pitchers: [spPitcher],
    };
    const input = editorStateToCreateInput(state);
    const p = input.roster.pitchers![0];
    expect(p.position).toBe("SP");
  });
});

describe("editorReducer — additional cases", () => {
  it("UPDATE_PLAYER patches a player by index", () => {
    const p1 = makePlayer("Alice");
    const p2 = makePlayer("Bob");
    const state = { ...initEditorState(), lineup: [p1, p2] };
    const next = editorReducer(state, {
      type: "UPDATE_PLAYER",
      section: "lineup",
      index: 1,
      player: { name: "Robert", contact: 80 },
    });
    expect(next.lineup[1].name).toBe("Robert");
    expect(next.lineup[1].contact).toBe(80);
    expect(next.lineup[0].name).toBe("Alice");
    expect(next.error).toBe("");
  });

  it.each(["SP", "RP"] as const)("gives a pitcher moved to %s that role when saved", (position) => {
    const from = position === "SP" ? "RP" : "SP";
    const pitcher: EditorPitcherPlayer = {
      id: "p1",
      name: "Pat",
      role: "pitcher",
      position: from,
      pitchingRole: from,
      handedness: "R",
      velocity: 50,
      control: 50,
      movement: 50,
    };
    const moved = editorReducer(
      { ...initEditorState(), pitchers: [pitcher] },
      { type: "UPDATE_PLAYER", section: "pitchers", index: 0, player: { position } },
    );
    expect(editorStateToCreateInput(moved).roster.pitchers?.[0]).toMatchObject({
      position,
      pitchingRole: position,
    });
  });

  it("keeps a swingman's role when something other than the position changes", () => {
    const pitchers = [
      { id: "p1", name: "Pat", role: "pitcher", position: "SP", pitchingRole: "SP/RP" },
    ] as EditorPitcherPlayer[];
    const next = editorReducer(
      { ...initEditorState(), pitchers },
      { type: "UPDATE_PLAYER", section: "pitchers", index: 0, player: { name: "Sam" } },
    );
    expect(next.pitchers[0].pitchingRole).toBe("SP/RP");
  });

  it.each([
    { position: "RP", saved: "SP", expected: "RP" },
    { position: "SP", saved: "RP", expected: "RP" },
    { position: "P", saved: "RP", expected: "RP" },
    { position: "RP", saved: "SP/RP", expected: "SP/RP" },
  ])(
    "saves a $position holding the old role $saved as $expected",
    ({ position, saved, expected }) => {
      const pitchers = [
        {
          id: "p1",
          name: "Pat",
          role: "pitcher",
          position,
          pitchingRole: saved,
          handedness: "R",
          velocity: 50,
          control: 50,
          movement: 50,
        },
      ] as EditorPitcherPlayer[];
      const input = editorStateToCreateInput({ ...initEditorState(), pitchers });
      expect(input.roster.pitchers?.[0].pitchingRole).toBe(expected);
    },
  );

  it("shows and saves a generated reliever as a reliever", () => {
    const pitcher = {
      id: "p1",
      name: "Pat",
      role: "pitcher",
      position: "P",
      pitchingRole: "RP",
      pitching: { velocity: 50, control: 50, movement: 50, stamina: 50 },
    };
    const team = {
      name: "T",
      city: "",
      roster: { lineup: [], bench: [], pitchers: [pitcher] },
    } as unknown as Parameters<typeof initEditorState>[0];
    const state = initEditorState(team);
    expect(state.pitchers[0].position).toBe("RP");
    expect(editorStateToCreateInput(state).roster.pitchers?.[0]).toMatchObject({
      position: "RP",
      pitchingRole: "RP",
    });
  });

  it("MOVE_DOWN at last index is a no-op", () => {
    const p1 = makePlayer("A");
    const state = { ...initEditorState(), lineup: [p1] };
    const next = editorReducer(state, { type: "MOVE_DOWN", section: "lineup", index: 0 });
    expect(next.lineup[0].name).toBe("A");
  });

  it("REORDER silently skips unknown IDs", () => {
    const p1 = makePlayer("A");
    const p2 = makePlayer("B");
    const state = { ...initEditorState(), lineup: [p1, p2] };
    const next = editorReducer(state, {
      type: "REORDER",
      section: "lineup",
      orderedIds: [p2.id, "unknown-id", p1.id],
    });
    expect(next.lineup.map((p) => p.name)).toEqual(["B", "A"]);
  });

  it("SET_ERROR sets error field", () => {
    const state = initEditorState();
    const next = editorReducer(state, { type: "SET_ERROR", error: "Something went wrong" });
    expect(next.error).toBe("Something went wrong");
  });

  it("APPLY_DRAFT populates all roster sections from draft", () => {
    const draft = {
      name: "Rockets",
      abbreviation: "ROC",
      city: "Houston",
      nickname: "Rockets",
      roster: {
        lineup: [
          {
            id: "d1",
            name: "Batter One",
            role: "batter" as const,
            position: "C",
            handedness: "R" as const,
            batting: { contact: 70, power: 65, speed: 60, stamina: 50 },
          },
        ],
        bench: [
          {
            id: "d2",
            name: "Bench Guy",
            role: "batter" as const,
            position: "C",
            handedness: "R" as const,
            batting: { contact: 55, power: 50, speed: 55, stamina: 50 },
          },
        ],
        pitchers: [
          {
            id: "d3",
            name: "Ace Pitcher",
            role: "pitcher" as const,
            position: "P",
            handedness: "R" as const,
            batting: { contact: 30, power: 25, speed: 30, stamina: 50 },
            pitching: { velocity: 90, control: 72, movement: 68, stamina: 60 },
          },
        ],
      },
    };
    const state = initEditorState();
    const next = editorReducer(state, { type: "APPLY_DRAFT", draft });
    expect(next.name).toBe("Rockets");
    expect(next.abbreviation).toBe("ROC");
    expect(next.city).toBe("Houston");
    expect(next.lineup).toHaveLength(1);
    expect(next.lineup[0].name).toBe("Batter One");
    expect(next.bench).toHaveLength(1);
    expect(next.pitchers).toHaveLength(1);
    expect(next.pitchers[0].velocity).toBe(90);
    expect(next.error).toBe("");
  });

  it("default case returns state unchanged for unknown action type", () => {
    const state = initEditorState();
    // Cast to bypass TS exhaustiveness check
    const next = editorReducer(state, { type: "UNKNOWN_ACTION" } as unknown as Parameters<
      typeof editorReducer
    >[1]);
    expect(next).toBe(state);
  });
});

describe("TRANSFER_PLAYER action", () => {
  it("moves a player from lineup to bench at the given index", () => {
    const p1 = makePlayer("Alice");
    const p2 = makePlayer("Bob");
    const p3 = makePlayer("Charlie");
    const state = { ...initEditorState(), lineup: [p1, p2], bench: [p3] };
    const next = editorReducer(state, {
      type: "TRANSFER_PLAYER",
      fromSection: "lineup",
      toSection: "bench",
      playerId: p1.id,
      toIndex: 0,
    });
    expect(next.lineup.map((p) => p.name)).toEqual(["Bob"]);
    expect(next.bench.map((p) => p.name)).toEqual(["Alice", "Charlie"]);
  });

  it("moves a player from bench to lineup at index 0", () => {
    const p1 = makePlayer("Alice");
    const p2 = makePlayer("Bob");
    const state = { ...initEditorState(), lineup: [p1], bench: [p2] };
    const next = editorReducer(state, {
      type: "TRANSFER_PLAYER",
      fromSection: "bench",
      toSection: "lineup",
      playerId: p2.id,
      toIndex: 0,
    });
    expect(next.bench).toHaveLength(0);
    expect(next.lineup.map((p) => p.name)).toEqual(["Bob", "Alice"]);
  });
});

describe("a full lineup", () => {
  const starters = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"].map((position) =>
    makePlayer(`Starter ${position}`, position),
  );
  const bench = [makePlayer("Benny", "LF"), makePlayer("Sam", "DH")];
  const state = { ...initEditorState(), lineup: starters, bench };
  const move = (fromSection: "lineup" | "bench", playerId: string, toIndex: number) =>
    editorReducer(state, {
      type: "TRANSFER_PLAYER",
      fromSection,
      toSection: fromSection === "lineup" ? "bench" : "lineup",
      playerId,
      toIndex,
    });

  it("trades a starter for whoever on the bench he is dropped on, who takes his position", () => {
    const next = move("lineup", starters[4].id, 1);
    expect(next.lineup[4]).toMatchObject({ name: "Sam", position: "SS" });
    expect(next.bench.map(({ name }) => name)).toEqual(["Benny", "Starter SS"]);
  });

  it("never takes a tenth player", () => {
    const next = move("bench", bench[0].id, 4);
    expect(next.lineup).toHaveLength(9);
    expect(next.lineup[4]).toMatchObject({ name: "Benny", position: "SS" });
    expect(next.bench.map(({ name }) => name)).toEqual(["Starter SS", "Sam"]);
  });

  it("lets a starter go to the end of the bench", () => {
    const next = move("lineup", starters[4].id, 2);
    expect(next.lineup).toHaveLength(8);
    expect(next.bench).toHaveLength(3);
  });
});

describe("validateEditorState — player name uniqueness", () => {
  const validLineup = [
    makePlayer("P1", "C"),
    makePlayer("P2", "1B"),
    makePlayer("P3", "2B"),
    makePlayer("P4", "3B"),
    makePlayer("P5", "SS"),
    makePlayer("P6", "LF"),
    makePlayer("P7", "CF"),
    makePlayer("P8", "RF"),
    makePlayer("P9", "DH"),
  ];

  it("rejects duplicate player names within the lineup", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        ...validLineup.slice(0, 8),
        { ...makePlayer("P1", "DH") }, // duplicate of first player
      ],
    };
    const err = validateEditorState(state);
    expect(err).toContain("Duplicate player name");
    expect(err).toContain('"P1"');
  });

  it("rejects a player name that matches a bench player (cross-slot)", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: validLineup,
      bench: [{ ...makePlayer("P1", "1B") }], // "P1" is already in lineup
    };
    const err = validateEditorState(state);
    expect(err).toContain("Duplicate player name");
  });

  it("is case-insensitive for player name uniqueness", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: [
        ...validLineup.slice(0, 8),
        { ...makePlayer("p1", "DH") }, // lowercase duplicate
      ],
    };
    const err = validateEditorState(state);
    expect(err).toContain("Duplicate player name");
  });

  it("accepts a fully unique roster across all slots", () => {
    const state = {
      ...withPitcher(),
      name: "Eagles",
      abbreviation: "EAG",
      lineup: validLineup,
      bench: [makePlayer("Bench Player", "1B")],
    };
    expect(validateEditorState(state)).toBe("");
  });
});

describe("fielding ratings", () => {
  const teams = JSON.parse(
    readFileSync(join(process.cwd(), "e2e/fixtures/metrics-teams.json"), "utf-8"),
  ).payload.teams as Parameters<typeof initEditorState>[0][];

  it("opening and saving a team without touching it adds no rating", () => {
    const { roster } = editorStateToCreateInput(initEditorState(teams[0]));
    for (const player of [...roster.lineup, ...(roster.bench ?? []), ...(roster.pitchers ?? [])]) {
      expect(player.batting ?? player.pitching).not.toHaveProperty("fielding");
    }
  });

  it("a rating someone set survives a round trip", () => {
    const state = initEditorState(teams[0]);
    const edited = {
      ...state,
      lineup: state.lineup.map((p, i) => (i === 0 ? { ...p, fielding: 77 } : p)),
      pitchers: state.pitchers.map((p, i) => (i === 0 ? { ...p, fielding: 44 } : p)),
    };
    const { roster } = editorStateToCreateInput(edited);
    expect(roster.lineup[0].batting?.fielding).toBe(77);
    expect(roster.pitchers?.[0].pitching?.fielding).toBe(44);
  });

  it("counts a raised glove toward the cap, but never the one a player came with", () => {
    const state = initEditorState(teams[0]);
    const withGlove = (glove: Partial<(typeof state.lineup)[number]>) =>
      validateEditorState({
        ...state,
        lineup: state.lineup.map((p, i) =>
          i === 0 ? { ...p, contact: 50, power: 50, speed: 50, ...glove } : p,
        ),
      });
    expect(withGlove({})).toBe("");
    expect(withGlove({ fielding: 95 })).toMatch(/over the stat cap \(198 \/ 180\)/);
    expect(withGlove({ fielding: 95, givenFielding: 95 })).toBe("");
    expect(withGlove({ fielding: 95, contact: 32 })).toBe("");
  });
});

describe("shirt numbers", () => {
  const POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
  const withNumbers = (...numbers: (number | undefined)[]) => ({
    ...withPitcher(),
    name: "Eagles",
    abbreviation: "EAG",
    lineup: POSITIONS.map((position, i) => ({
      ...makePlayer(`Player ${i}`, position),
      jerseyNumber: numbers[i],
    })),
  });

  it("must differ, and the message names both players and the number", () => {
    expect(validateEditorState(withNumbers(5, 24, 24))).toBe(
      "Player 1 and Player 2 both wear number 24. Give one of them another number.",
    );
    expect(validateEditorState(withNumbers(5, 24, 0))).toBe("");
  });

  it("may be left open for several players", () => {
    expect(validateEditorState(withNumbers())).toBe("");
  });

  it("survive opening and saving a team", () => {
    const { roster } = editorStateToCreateInput(withNumbers(5, 24, 0));
    const team = { roster: { schemaVersion: 1, ...roster } } as TeamWithRoster;
    const { lineup } = editorStateToCreateInput(initEditorState(team)).roster;
    expect(lineup.slice(0, 4).map((p) => p.jerseyNumber)).toEqual([5, 24, 0, undefined]);
  });

  it("don't cost anybody their look when a team is opened and saved", () => {
    const { roster } = editorStateToCreateInput(withNumbers(5, 24, 0));
    const looks = playerLooks("ct_a", { hitters: roster.lineup, pitchers: [] });
    const lineup = roster.lineup.map((p) => ({ ...p, look: looks.get(p.id) }));
    const team = { roster: { schemaVersion: 1, ...roster, lineup } } as TeamWithRoster;
    const saved = editorStateToCreateInput(initEditorState(team)).roster.lineup;
    expect(saved.map((p) => p.look)).toEqual(lineup.map((p) => p.look));
  });

  it("count as none when nobody can wear them", () => {
    const { roster } = editorStateToCreateInput(withNumbers(250));
    const team = { roster: { schemaVersion: 1, ...roster } } as TeamWithRoster;
    expect(initEditorState(team).lineup[0].jerseyNumber).toBeUndefined();
  });

  it("come with a generated team, all different", () => {
    const draft = generateDefaultCustomTeamDraft("numbers");
    const { lineup, bench, pitchers } = editorReducer(initEditorState(), {
      type: "APPLY_DRAFT",
      draft,
    });
    const numbers = [...lineup, ...bench, ...pitchers].map((p) => p.jerseyNumber);
    expect(numbers.every((n) => n !== undefined)).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
  });

  it.each([
    ["their own when the form shows it as free", 24, 60, 24],
    ["the one saved for them when a teammate wears theirs", 5, 60, 60],
    ["none when teammates wear both", 5, 7, undefined],
  ])("of an imported player are %s", (_, jerseyNumber, savedNumber, shown) => {
    const player = { ...makePlayer("New"), jerseyNumber };
    const { bench } = editorReducer(withNumbers(5, 7), {
      type: "ADD_PLAYER",
      section: "bench",
      player,
      savedNumber,
    });
    expect(bench[0].jerseyNumber).toBe(shown);
  });
});
