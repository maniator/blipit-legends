import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { editorReducer, initEditorState, listEditorProblems, openSpots } from "./editorState";
import CustomTeamEditor from "./index";
import { makeBlankBatter, makeBlankPitcher } from "./RosterSections";

const createTeam = vi.fn();
vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: () => ({ teams: [], loading: false, createTeam, updateTeam: vi.fn() }),
}));

window.HTMLElement.prototype.scrollIntoView = vi.fn();

const draft = generateDefaultCustomTeamDraft(7);
const typeName = (value: string) =>
  editorReducer(initEditorState(), { type: "SET_FIELD", field: "name", value });

describe("starting a team", () => {
  it("keeps a typed name and city when a random team is generated", () => {
    let state = typeName("Pickles");
    state = editorReducer(state, { type: "SET_FIELD", field: "city", value: "Dill Town" });
    state = editorReducer(state, { type: "APPLY_DRAFT", draft });
    expect(state).toMatchObject({ name: "Pickles", city: "Dill Town", abbreviation: "DTP" });
    expect(listEditorProblems(state)).toEqual([]);
  });

  it("replaces a generated name with the next one", () => {
    const next = generateDefaultCustomTeamDraft(8);
    const first = editorReducer(initEditorState(), { type: "APPLY_DRAFT", draft });
    expect(editorReducer(first, { type: "APPLY_DRAFT", draft: next }).name).toBe(next.name);
  });

  it("brings back the roster that a random team replaced", () => {
    const player = { ...makeBlankBatter(), name: "My Star" };
    const mine = editorReducer(initEditorState(), {
      type: "ADD_PLAYER",
      section: "lineup",
      player,
    });
    const replaced = editorReducer(mine, { type: "APPLY_DRAFT", draft });
    expect(replaced.lineup).toHaveLength(9);
    expect(editorReducer(replaced, { type: "UNDO_DRAFT" }).lineup.map((p) => p.name)).toEqual([
      "My Star",
    ]);
  });

  it("fills only the open spots around the players already there", () => {
    const player = { ...makeBlankBatter(), name: "My Star", position: "SS" };
    let state = editorReducer(typeName("Pickles"), {
      type: "ADD_PLAYER",
      section: "lineup",
      player,
    });
    state = editorReducer(state, { type: "FILL_ROSTER", draft });
    expect(state.lineup[0].name).toBe("My Star");
    expect(openSpots(state)).toEqual({ lineup: [], bench: 0, pitchers: 0 });
    expect(listEditorProblems(state)).toEqual([]);
  });

  it("suggests a short name until the user types one", () => {
    const suggested = typeName("Eagles");
    expect(suggested.abbreviation).toBe("EAG");
    const own = editorReducer(suggested, {
      type: "SET_FIELD",
      field: "abbreviation",
      value: "EGL",
    });
    expect(
      editorReducer(own, { type: "SET_FIELD", field: "city", value: "Austin" }).abbreviation,
    ).toBe("EGL");
  });

  it("starts new players within the stat cap", () => {
    const hitters = Array.from({ length: 200 }, () => ({ ...makeBlankBatter(), name: "A" }));
    const state = {
      ...initEditorState(),
      bench: hitters as never,
      pitchers: [makeBlankPitcher()] as never,
    };
    expect(listEditorProblems(state).filter((text) => /stat cap/.test(text))).toEqual([]);
  });

  it("refuses more than nine in the lineup", () => {
    const full = editorReducer(initEditorState(), { type: "APPLY_DRAFT", draft });
    const extra = editorReducer(full, {
      type: "ADD_PLAYER",
      section: "lineup",
      player: { ...makeBlankBatter(), name: "One Too Many" },
    });
    expect(listEditorProblems(extra)).toEqual([expect.stringMatching(/lineup has 10 players/)]);
  });
});

describe("the form of a new team", () => {
  beforeEach(() => createTeam.mockReset().mockResolvedValue("ct_1"));
  const open = () => render(<CustomTeamEditor onSave={vi.fn()} onCancel={vi.fn()} />);
  const click = (id: string) => fireEvent.click(screen.getByTestId(id));

  it("lists everything that is wrong at once", () => {
    open();
    click("custom-team-add-lineup-player-button");
    click("custom-team-save-button");
    const summary = screen.getByTestId("custom-team-editor-error-summary");
    const problems = within(summary).getAllByRole("listitem");
    expect(problems.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/team name/i),
      expect.stringMatching(/abbreviation/i),
      expect.stringMatching(/must have a name/i),
      expect.stringMatching(/missing position/i),
    ]);
    expect(createTeam).not.toHaveBeenCalled();
  });

  it("brings back unsaved work after the page went away, and can start over", () => {
    const { unmount } = open();
    fireEvent.change(screen.getByTestId("custom-team-name-input"), {
      target: { value: "Pickles" },
    });
    unmount();
    open();
    expect(screen.getByTestId("custom-team-name-input")).toHaveValue("Pickles");
    click("custom-team-start-over-button");
    expect(screen.getByTestId("custom-team-name-input")).toHaveValue("");
    expect(screen.queryByTestId("custom-team-kept-draft")).toBeNull();
  });

  it.each(["custom-team-cancel-button", "custom-team-save-button"])(
    "keeps nothing after %s",
    async (button) => {
      const { unmount } = open();
      click("custom-team-regenerate-defaults-button");
      click(button);
      await vi.waitFor(() => expect(sessionStorage).toHaveLength(0));
      unmount();
      open();
      expect(screen.queryByTestId("custom-team-kept-draft")).toBeNull();
    },
  );

  it("shows one line of stats for each generated player until asked for more", () => {
    open();
    click("custom-team-regenerate-defaults-button");
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
    fireEvent.click(screen.getAllByTestId("custom-team-player-stats-toggle")[0]);
    expect(screen.getAllByRole("slider")).toHaveLength(5);
  });
});
