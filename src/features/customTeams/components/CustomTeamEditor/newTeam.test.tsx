import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import { fireEvent, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  click,
  openList,
  openLook,
  openPart,
  openTab,
  renderEditor,
  rows,
} from "@test/helpers/teamEditor";

import { makeBlankBatter, makeBlankPitcher } from "./blankPlayers";
import { editorReducer, initEditorState, listEditorProblems, openSpots } from "./editorState";

const createTeam = vi.fn();
vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: () => ({
    teams: [{ id: "ct_x", name: "Marlins" }],
    loading: false,
    createTeam,
    updateTeam: vi.fn(),
  }),
}));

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
    expect(openSpots(state)).toEqual({ lineup: [], bench: [], pitchers: [] });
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
    expect(listEditorProblems(state).filter(({ text }) => /stat cap/.test(text))).toEqual([]);
  });

  it("refuses more than nine in the lineup", () => {
    const full = editorReducer(initEditorState(), { type: "APPLY_DRAFT", draft });
    const extra = editorReducer(full, {
      type: "ADD_PLAYER",
      section: "lineup",
      player: { ...makeBlankBatter(), name: "One Too Many" },
    });
    expect(listEditorProblems(extra)).toEqual([
      { part: "players", text: expect.stringMatching(/lineup has 10 players/) },
    ]);
  });
});

describe("the form of a new team", () => {
  beforeEach(() => createTeam.mockReset().mockResolvedValue("ct_1"));
  const open = (onCancel = vi.fn()) => renderEditor({ onCancel });

  it("lists everything that is wrong at once", () => {
    open();
    openPart("players");
    click("custom-team-add-lineup-player-button");
    click("custom-team-player-done");
    click("custom-team-save-button");
    const summary = screen.getByTestId("custom-team-editor-error-summary");
    const problems = within(summary).getAllByRole("listitem");
    expect(problems.map((item) => item.textContent)).toEqual([
      expect.stringMatching(/team name/i),
      expect.stringMatching(/short name/i),
      expect.stringMatching(/must have a name/i),
      expect.stringMatching(/nobody in the lineup plays/i),
      expect.stringMatching(/at least one pitcher/i),
    ]);
    expect(createTeam).not.toHaveBeenCalled();
    expect(summary).toHaveFocus();
  });

  it("goes to the field a problem is about, also when its page is open already", () => {
    open();
    openPart("players");
    click("custom-team-save-button");
    fireEvent.click(screen.getByRole("button", { name: /team name/i }));
    expect(screen.getByTestId("custom-team-name-input")).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: /short name/i }));
    expect(screen.getByTestId("custom-team-abbreviation-input")).toHaveFocus();
  });

  it("leads from each problem to where it can be fixed, and drops it once it is", () => {
    open();
    openPart("players");
    click("custom-team-add-lineup-player-button");
    click("custom-team-player-done");
    click("custom-team-save-button");
    fireEvent.click(screen.getByRole("button", { name: /must have a name/i }));
    const name = screen.getByTestId("custom-team-player-name-input");
    expect(name).toHaveAttribute("aria-invalid", "true");
    fireEvent.change(name, { target: { value: "Sam Reyes" } });
    // Only this player's problems show here, and there are none left.
    expect(screen.queryByTestId("custom-team-editor-error-summary")).toBeNull();
    click("custom-team-player-done");
    fireEvent.click(screen.getByRole("button", { name: /team name/i }));
    expect(screen.getByTestId("custom-team-name-input")).toHaveFocus();
  });

  it("doesn't take the name of another team", () => {
    open();
    click("custom-team-regenerate-defaults-button");
    fireEvent.change(screen.getByTestId("custom-team-name-input"), {
      target: { value: "marlins " },
    });
    expect(screen.queryByTestId("custom-team-save-button")).toBeNull();
    openPart("players");
    click("custom-team-save-button");
    expect(createTeam).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /already have a team called marlins/i }));
    expect(screen.getByTestId("custom-team-name-input")).toHaveAccessibleDescription(
      /already have a team with this name/i,
    );
  });

  it("gives a player made by hand a number and an even start, and offers another", () => {
    open();
    openPart("players");
    openList("pitchers");
    click("custom-team-add-pitcher-button");
    const number = () => screen.getByTestId<HTMLInputElement>("custom-team-player-number-input");
    const first = number().value;
    expect(first).toMatch(/^\d+$/);
    expect(screen.getByLabelText("Throws").textContent).toBe("RightLeft");
    click("custom-team-add-another");
    expect(number().value).toMatch(/^\d+$/);
    expect(number().value).not.toBe(first);
    click("custom-team-player-done");
    openList("bench");
    click("custom-team-add-bench-player-button");
    openTab("ratings");
    expect(screen.getByText(/= 180 \/ 180/)).toBeInTheDocument();
  });

  it("marks the first step while the name is missing, and leaves that out of the look", () => {
    open();
    openPart("players");
    expect(screen.getByTestId("team-step-name")).toHaveTextContent("something is missing");
    click("custom-team-save-button");
    openPart("look");
    expect(screen.queryByTestId("custom-team-editor-error-summary")).toBeNull();
  });

  it("goes through three steps, and offers to save as soon as nothing is missing", () => {
    open();
    expect(screen.queryByTestId("custom-team-save-button")).toBeNull();
    click("custom-team-next-step");
    expect(screen.getByTestId("team-step-look")).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    click("custom-team-next-step");
    expect(screen.queryByTestId("custom-team-next-step")).toBeNull();
    click("custom-team-fill-roster-button");
    const counts = (["lineup", "bench", "pitchers"] as const).map((section) => {
      openList(section);
      return rows().length;
    });
    expect(counts).toEqual([9, 4, 13]);
    click("custom-team-previous-step");
    openPart("name");
    fireEvent.change(screen.getByTestId("custom-team-name-input"), {
      target: { value: "Pickles" },
    });
    expect(screen.getByTestId("custom-team-save-button")).toBeInTheDocument();
  });

  it("asks before saving, because main ratings can't change afterwards", () => {
    open();
    click("custom-team-regenerate-defaults-button");
    click("custom-team-save-button");
    expect(screen.getByRole("alertdialog")).toHaveTextContent(/main ratings can’t change/);
    click("confirm-window-way-out");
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

  it("keeps a change to nothing but the logo on the uniforms", () => {
    const { unmount } = open();
    openLook("mascot");
    fireEvent.click(screen.getByRole("checkbox", { name: /logo/i }));
    unmount();
    open();
    openLook("mascot");
    expect(screen.getByRole("checkbox", { name: /logo/i })).not.toBeChecked();
  });

  it.each(["custom-team-cancel-button", "custom-team-save-button"])(
    "keeps nothing after %s",
    async (button) => {
      const { unmount } = open();
      click("custom-team-regenerate-defaults-button");
      click(button);
      click("confirm-window-go-ahead");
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

  it("shows a line for each generated player, and all of one after a tap", () => {
    open();
    click("custom-team-regenerate-defaults-button");
    openPart("players");
    expect(rows()).toHaveLength(9);
    expect(rows()[0]).toHaveTextContent(/Contact \d+ · Power \d+ · Speed \d+/);
    fireEvent.click(rows()[0]);
    openTab("ratings");
    for (const name of ["Contact", "Power", "Speed", "Fielding", "Stamina"]) {
      expect(screen.getByRole("slider", { name })).toBeInTheDocument();
    }
  });
});
