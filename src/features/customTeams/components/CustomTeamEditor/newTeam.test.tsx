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

  it("gives hitters without a position an open one, never fills past nine, and can be undone", () => {
    const add = (state: ReturnType<typeof initEditorState>, name: string) =>
      editorReducer(state, {
        type: "ADD_PLAYER",
        section: "lineup",
        player: { ...makeBlankBatter(), name, position: "" },
      });
    const mine = add(typeName("Pickles"), "My Star");
    const filled = editorReducer(mine, { type: "FILL_ROSTER", draft });
    expect(filled.lineup).toHaveLength(9);
    expect(listEditorProblems(filled)).toEqual([]);
    expect(editorReducer(filled, { type: "UNDO_DRAFT" }).lineup).toEqual(mine.lineup);
    const nine = "ABCDEFGHI".split("").reduce(add, typeName("Pickles"));
    expect(editorReducer(nine, { type: "FILL_ROSTER", draft }).lineup).toHaveLength(9);
  });

  it("keeps the user's own roster through several random teams, and edits made to one", () => {
    const mine = editorReducer(initEditorState(), {
      type: "ADD_PLAYER",
      section: "lineup",
      player: { ...makeBlankBatter(), name: "My Star" },
    });
    let state = editorReducer(mine, { type: "APPLY_DRAFT", draft });
    state = editorReducer(state, { type: "APPLY_DRAFT", draft: generateDefaultCustomTeamDraft(8) });
    expect(editorReducer(state, { type: "UNDO_DRAFT" }).lineup).toEqual(mine.lineup);
    const edited = editorReducer(state, {
      type: "UPDATE_PLAYER",
      section: "lineup",
      index: 0,
      player: { name: "Renamed" },
    });
    const back = editorReducer(edited, { type: "UNDO_DRAFT" });
    expect(back.lineup).toEqual(mine.lineup);
    expect(editorReducer(back, { type: "UNDO_DRAFT" }).lineup).toEqual(edited.lineup);
  });

  it("still has the user's own roster after filling a spot in a random team", () => {
    const mine = editorReducer(initEditorState(), {
      type: "ADD_PLAYER",
      section: "lineup",
      player: { ...makeBlankBatter(), name: "My Star" },
    });
    const random = editorReducer(mine, { type: "APPLY_DRAFT", draft });
    const short = editorReducer(random, { type: "REMOVE_PLAYER", section: "bench", index: 0 });
    const filled = editorReducer(short, { type: "FILL_ROSTER", draft });
    const undone = editorReducer(filled, { type: "UNDO_DRAFT" });
    expect(undone.bench).toEqual(short.bench);
    expect(editorReducer(undone, { type: "UNDO_DRAFT" }).lineup).toEqual(mine.lineup);
  });

  it("suggests nothing made up for a name in another alphabet", () => {
    const state = editorReducer(typeName("Тигры"), {
      type: "SET_FIELD",
      field: "city",
      value: "Omaha",
    });
    expect(state.abbreviation).toBe("OMA");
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
  const open = (onCancel = vi.fn()) =>
    render(<CustomTeamEditor onSave={vi.fn()} onCancel={onCancel} />);
  const click = (id: string) => fireEvent.click(screen.getByTestId(id));

  it("lists everything that is wrong at once", () => {
    open();
    click("custom-team-add-lineup-player-button");
    click("custom-team-save-button");
    const summary = screen.getByTestId("custom-team-editor-error-summary");
    const problems = within(summary).getAllByRole("listitem");
    expect(problems.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/team name/i),
      expect.stringMatching(/short name/i),
      expect.stringMatching(/must have a name/i),
      expect.stringMatching(/missing position/i),
    ]);
    expect(createTeam).not.toHaveBeenCalled();
  });

  it("says before saving what can't change afterwards", () => {
    open();
    expect(screen.getByTestId("custom-team-lock-warning")).toHaveTextContent(
      /ratings can’t change. Names can/,
    );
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

  it("keeps a change to nothing but the logo on the uniforms", () => {
    const { unmount } = open();
    fireEvent.click(screen.getByRole("checkbox", { name: /logo/i }));
    unmount();
    open();
    expect(screen.getByRole("checkbox", { name: /logo/i })).not.toBeChecked();
  });

  it.each(["custom-team-cancel-button", "custom-team-save-button"])(
    "keeps nothing after %s",
    async (button) => {
      const { unmount } = open();
      click("custom-team-regenerate-defaults-button");
      click(button);
      if (button === "custom-team-cancel-button") click("confirm-window-go-ahead");
      await vi.waitFor(() => expect(sessionStorage).toHaveLength(0));
      unmount();
      open();
      expect(screen.queryByTestId("custom-team-kept-draft")).toBeNull();
    },
  );

  it("keeps editing after the way out of the question about leaving", () => {
    const onCancel = vi.fn();
    open(onCancel);
    click("custom-team-regenerate-defaults-button");
    const nameInput = screen.getByTestId<HTMLInputElement>("custom-team-name-input");
    const name = nameInput.value;
    click("custom-team-cancel-button");
    click("confirm-window-way-out");
    expect(onCancel).not.toHaveBeenCalled();
    expect(nameInput).toHaveValue(name);
  });

  it("leaves without a question when nothing was entered", () => {
    const onCancel = vi.fn();
    open(onCancel);
    click("custom-team-cancel-button");
    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("shows one line of stats for each generated player until asked for more", () => {
    open();
    click("custom-team-regenerate-defaults-button");
    expect(screen.queryAllByRole("slider")).toHaveLength(0);
    fireEvent.click(screen.getAllByTestId("custom-team-player-stats-toggle")[0]);
    expect(screen.getAllByRole("slider")).toHaveLength(5);
  });
});
