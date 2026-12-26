import { canRun3D } from "@blipit/broadcast/support";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { autoTeamColors } from "@shared/utils/teamColors";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import type * as React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { makeTeam } from "@test/helpers/customTeams";
import {
  click,
  openList,
  openLook,
  openPart,
  openPlayer,
  openTab,
  renderEditor,
  rows,
  save,
} from "@test/helpers/teamEditor";

import { generateDefaultCustomTeamDraft } from "../../generation/generateDefaultTeam";
import { CustomTeamLockedError } from "../../storage/errors";
import { editorReducer, editorStateToCreateInput, initEditorState } from "./editorState";

vi.mock("@blipit/broadcast/support", () => ({ canRun3D: vi.fn(() => true) }));
vi.mock("@blipit/broadcast/components/UniformModel", () => ({
  default: ({
    children: _,
    equipmentAction,
    ...props
  }: {
    children: React.ReactNode;
    equipmentAction?: { label: string; onClick: () => void };
  }) => (
    <>
      <output data-testid="uniform-model">{JSON.stringify(props)}</output>
      {equipmentAction && (
        <button type="button" onClick={equipmentAction.onClick}>
          {equipmentAction.label}
        </button>
      )}
    </>
  ),
}));
vi.mock("@shared/hooks/useCustomTeams", () => ({ useCustomTeams: vi.fn() }));

const createTeam = vi.fn();
const updateTeam = vi.fn();

const roster = editorStateToCreateInput(
  editorReducer(initEditorState(), {
    type: "APPLY_DRAFT",
    draft: generateDefaultCustomTeamDraft(1),
  }),
).roster;
const team = makeTeam({
  id: "ct_a",
  name: "Eagles",
  abbreviation: "EAG",
  roster: { schemaVersion: 1, ...roster } as TeamWithRoster["roster"],
});

const show = (existing?: TeamWithRoster) => {
  renderEditor({ team: existing });
  // A new team is complete once it has players.
  if (!existing) click("custom-team-regenerate-defaults-button");
  openLook("colors");
};
const swatch = (field: "main" | "accent", name: string) =>
  within(screen.getByTestId(`ct-color-${field}`)).getByRole<HTMLInputElement>("radio", { name });

describe("team colors in the editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.mocked(canRun3D).mockReturnValue(true);
    createTeam.mockResolvedValue("ct_new");
    updateTeam.mockResolvedValue(undefined);
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [],
      loading: false,
      createTeam,
      updateTeam,
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });
  });

  it("shows the picked colors on 3D players without asking", async () => {
    show(team);
    fireEvent.click(swatch("main", "Navy"));
    const model = JSON.parse((await screen.findByTestId("uniform-model")).textContent!);
    expect(model).toMatchObject({
      colors: { primary: swatch("main", "Navy").value },
      abbreviation: "EAG",
    });
    // Two of the team's own players, each with a look of their own.
    expect(model.players).toHaveLength(2);
    expect(model.players[0].look.face).toEqual(expect.any(String));
  });

  it("draws the uniforms where 3D can't run", () => {
    vi.mocked(canRun3D).mockReturnValue(false);
    show(team);
    expect(screen.queryByTestId("uniform-model")).not.toBeInTheDocument();
    expect(screen.getByTestId("uniform-home")).toBeInTheDocument();
    expect(screen.getByText(/this device can’t show 3D/)).toBeInTheDocument();
  });

  it("moves the picture to what is being changed, with a bat for its color", () => {
    show(team);
    const { name } = roster.lineup.find(({ position }) => position !== "DH")!;
    openPlayer(name, "gear");
    const model = () => JSON.parse(screen.getByTestId("uniform-model").textContent!);
    expect(model().players[0].holds).not.toBe("bat");
    expect(model().shot).toBe("whole");
    const pickAnother = (label: string) => {
      const colors = within(screen.getByRole("group", { name: label })).getAllByRole("radio");
      fireEvent.click(colors.find((color) => !(color as HTMLInputElement).checked)!);
    };
    pickAnother("Bat");
    expect(model().players[0].holds).toBe("bat");
    expect(model().shot).toBe("hands");
    pickAnother("Glove");
    expect(model().players[0].holds).not.toBe("bat");
    openTab("face");
    expect(model().shot).toBe("face");
  });

  it("asks before the 3D download when the browser saves data", () => {
    vi.stubGlobal("navigator", { ...navigator, connection: { saveData: true } });
    show(team);
    expect(screen.queryByTestId("uniform-model")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /show in 3D/i }));
    expect(screen.getByTestId("uniform-model")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("starts on the automatic colors of a team that never picked any", () => {
    show(team);
    expect(swatch("main", "Crimson").checked).toBe(true);
    expect(swatch("accent", "Black").checked).toBe(true);
    expect(screen.getByTestId("custom-team-colors-reset").getAttribute("aria-disabled")).toBe(
      "true",
    );
  });

  it("starts on the saved colors", () => {
    show({ ...team, colors: { primary: "#4b2a7b", secondary: "#ffd700" } });
    expect(swatch("main", "Purple").checked).toBe(true);
    expect(swatch("accent", "Yellow").checked).toBe(true);
  });

  it("saves only the colors when only they changed", async () => {
    show(team);
    fireEvent.click(swatch("main", "Teal"));
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", {
      colors: { primary: "#0f6b73", secondary: "#1d1d1f" },
    });
  });

  it("saves the roster too when both changed", async () => {
    show(team);
    fireEvent.click(swatch("accent", "Gold"));
    openPart("players");
    openList("pitchers");
    fireEvent.click(rows().at(-1)!);
    const position = screen.getByTestId<HTMLSelectElement>("custom-team-player-position-select");
    fireEvent.change(position, { target: { value: position.value === "SP" ? "RP" : "SP" } });
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", {
      colors: { primary: "#9d1c2b", secondary: "#f0b323" },
      roster: expect.any(Object),
    });
  });

  it("lets a fielder bat and throw from different sides", async () => {
    show(team);
    openPlayer(roster.lineup[0].name);
    fireEvent.change(screen.getByLabelText("Bats"), { target: { value: "R" } });
    fireEvent.change(screen.getByLabelText("Throws"), { target: { value: "L" } });
    await save();
    const updated = updateTeam.mock.calls[0][1].roster;
    expect(updated.lineup[0]).toMatchObject({ handedness: "R", throwingHand: "L" });
  });

  it("follows batting automatically, keeps manual choices, and keeps the arm when switching", async () => {
    show(team);
    openPlayer(roster.lineup[0].name);
    const bats = screen.getByLabelText<HTMLSelectElement>("Bats");
    const throws = screen.getByLabelText<HTMLSelectElement>("Throws");
    fireEvent.change(bats, { target: { value: "L" } });
    expect(throws.selectedOptions[0]).toHaveTextContent("Automatic (Left)");
    expect(JSON.parse(screen.getByTestId("uniform-model").textContent!).players[0].side).toBe("L");
    fireEvent.change(throws, { target: { value: "R" } });
    fireEvent.change(bats, { target: { value: "R" } });
    fireEvent.change(bats, { target: { value: "L" } });
    expect(throws.value).toBe("R");
    fireEvent.change(throws, { target: { value: "" } });
    fireEvent.change(bats, { target: { value: "S" } });
    expect(throws.value).toBe("L");
    await save();
    expect(updateTeam.mock.calls[0][1].roster.lineup[0]).toMatchObject({
      handedness: "S",
      throwingHand: "L",
    });
  });

  it("saves only the colors when a roster edit was undone", async () => {
    show(team);
    openPlayer(roster.lineup[0].name);
    const select = screen.getByTestId<HTMLSelectElement>("custom-team-player-position-select");
    const original = select.value;
    fireEvent.change(select, { target: { value: original === "C" ? "SS" : "C" } });
    fireEvent.change(select, { target: { value: original } });
    openLook("colors");
    fireEvent.click(swatch("main", "Teal"));
    await save();
    expect(Object.keys(updateTeam.mock.calls[0][1])).toEqual(["colors"]);
  });

  it("saves colors for an imported team whose roster the editor would reject", async () => {
    show({ ...team, abbreviation: undefined });
    fireEvent.click(swatch("main", "Teal"));
    await save();
    expect(Object.keys(updateTeam.mock.calls[0][1])).toEqual(["colors"]);
  });

  it("does not count a pick that was undone", async () => {
    show(team);
    fireEvent.click(swatch("main", "Teal"));
    fireEvent.click(swatch("main", "Crimson"));
    await save();
    // Back on the automatic color, so nothing was picked.
    expect(updateTeam).not.toHaveBeenCalled();
  });

  it("saves the roster after a player was added and removed again", async () => {
    show(team);
    openPart("players");
    openList("pitchers");
    const count = rows().length;
    click("custom-team-add-pitcher-button");
    click("team-editor-player-menu");
    click("custom-team-remove-player-button");
    click("confirm-window-go-ahead");
    expect(rows()).toHaveLength(count);
    openLook("colors");
    fireEvent.click(swatch("main", "Teal"));
    await save();
    expect(Object.keys(updateTeam.mock.calls[0][1])).toEqual(["colors", "roster"]);
  });

  it("explains in plain words why a locked team's roster was not saved", async () => {
    updateTeam.mockRejectedValue(new CustomTeamLockedError("ct_a"));
    show(team);
    fireEvent.click(swatch("main", "Teal"));
    await save();
    await waitFor(() =>
      expect(screen.getByRole("alert").textContent).toContain(
        "save only its colors, logo or jersey",
      ),
    );
  });

  it("does not save colors that nobody picked", async () => {
    show(team);
    await save();
    // Nothing changed, so the roster is left alone and no update is sent.
    expect(updateTeam).not.toHaveBeenCalled();
  });

  it("takes any color from the custom picker", async () => {
    show(team);
    fireEvent.change(screen.getByTestId("ct-color-main-custom"), { target: { value: "#123456" } });
    expect(screen.getByTestId("ct-color-main").textContent).toContain("Main color: Custom");
    await save();
    expect(updateTeam.mock.calls[0][1].colors.primary).toBe("#123456");
  });

  it("goes back to the automatic colors", () => {
    show({ ...team, colors: { primary: "#4b2a7b", secondary: "#ffd700" } });
    fireEvent.click(screen.getByTestId("custom-team-colors-reset"));
    expect(swatch("main", "Crimson").checked).toBe(true);
    expect(screen.getByTestId("custom-team-colors-reset").getAttribute("aria-disabled")).toBe(
      "true",
    );
  });

  it("gives a generated team back the colors it came with", () => {
    const colors = { primary: "#4b2a7b", secondary: "#ffd700" };
    const autogen = { version: 1, theme: "mix", parity: "mixed", baseSeed: "s" } as const;
    show({ ...team, colors, autogen });
    const undo = screen.getByRole("button", { name: "Undo color change" });
    expect(undo.getAttribute("aria-disabled")).toBe("true");
    fireEvent.click(swatch("main", "Crimson"));
    fireEvent.click(undo);
    expect(swatch("main", "Purple").checked).toBe(true);
  });

  it.each(["Crimson", "Forest green"])("says when a %s accent can't be read", (accent) => {
    show({ ...team, colors: { primary: "#9d1c2b", secondary: "#f0b323" } });
    expect(screen.queryByText(/hard to read/)).toBeNull();
    fireEvent.click(swatch("accent", accent));
    expect(screen.getByText(/hard to read/)).toBeTruthy();
  });

  it("says a pale main color wears gray on the road", () => {
    show({ ...team, colors: { primary: "#9d1c2b", secondary: "#f0b323" } });
    fireEvent.click(swatch("main", "Yellow"));
    expect(screen.getByText(/On the road it wears gray/)).toBeTruthy();
  });

  it("keeps a dark main color as the road jersey", () => {
    show({ ...team, colors: { primary: "#9d1c2b", secondary: "#f0b323" } });
    fireEvent.click(swatch("main", "Purple"));
    expect(screen.queryByText(/On the road it wears gray/)).toBeNull();
  });

  it("creates a new team under the id whose automatic colors it showed", async () => {
    show();
    const shown = within(screen.getByTestId("team-colors-section"))
      .getAllByRole<HTMLInputElement>("radio")
      .filter((radio) => radio.checked)
      .map((radio) => radio.value);
    await save();
    const [input, meta] = createTeam.mock.calls[0];
    expect(input.colors).toBeUndefined();
    const { primary, secondary } = autoTeamColors(meta.id);
    expect(shown).toEqual([primary, secondary]);
  });

  it("keeps picked colors when a random team is generated", async () => {
    show();
    fireEvent.click(swatch("main", "Pink"));
    openPart("name");
    click("custom-team-regenerate-defaults-button");
    await save();
    expect(createTeam.mock.calls[0][0].colors.primary).toBe("#e45c96");
  });
});
