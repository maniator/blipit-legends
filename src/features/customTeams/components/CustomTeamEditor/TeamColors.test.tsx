import * as React from "react";

import { canRun3D } from "@feat/broadcast/support";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { autoTeamColors } from "@shared/utils/teamColors";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { makeTeam } from "@test/helpers/customTeams";

import { generateDefaultCustomTeamDraft } from "../../generation/generateDefaultTeam";
import { CustomTeamLockedError } from "../../storage/errors";
import { editorReducer, editorStateToCreateInput, initEditorState } from "./editorState";
import CustomTeamEditor from "./index";

vi.mock("@feat/broadcast/support", () => ({ canRun3D: vi.fn(() => true) }));
vi.mock("@feat/broadcast/components/UniformModel", () => ({
  default: (props: object) => <output data-testid="uniform-model">{JSON.stringify(props)}</output>,
}));
window.HTMLElement.prototype.scrollIntoView = vi.fn();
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

const show = (existing?: TeamWithRoster) =>
  render(<CustomTeamEditor team={existing} onSave={vi.fn()} onCancel={vi.fn()} />);
const swatch = (field: "main" | "accent", name: string) =>
  within(screen.getByTestId(`ct-color-${field}`)).getByRole<HTMLInputElement>("radio", { name });
const save = () =>
  act(async () => {
    fireEvent.click(screen.getByTestId("custom-team-save-button"));
  });

describe("team colors in the editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it("shows the picked colors on 3D players when asked", async () => {
    show(team);
    fireEvent.click(swatch("main", "Navy"));
    expect(screen.queryByTestId("uniform-model")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("uniform-3d-toggle"));
    const model = await screen.findByTestId("uniform-model");
    expect(JSON.parse(model.textContent!)).toMatchObject({
      colors: { primary: swatch("main", "Navy").value },
      abbreviation: "EAG",
    });
    fireEvent.click(screen.getByTestId("uniform-3d-toggle"));
    expect(screen.queryByTestId("uniform-model")).not.toBeInTheDocument();
  });

  it("offers no 3D players where 3D can't run", () => {
    vi.mocked(canRun3D).mockReturnValueOnce(false);
    show(team);
    expect(screen.queryByTestId("uniform-3d-toggle")).not.toBeInTheDocument();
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
    const lastPitcher = screen
      .getAllByTestId<HTMLSelectElement>("custom-team-player-position-select")
      .at(-1)!;
    fireEvent.change(lastPitcher, {
      target: { value: lastPitcher.value === "SP" ? "RP" : "SP" },
    });
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", {
      colors: { primary: "#9d1c2b", secondary: "#f0b323" },
      roster: expect.any(Object),
    });
  });

  it("saves only the colors when a roster edit was undone", async () => {
    show(team);
    const select = screen.getAllByTestId<HTMLSelectElement>(
      "custom-team-player-position-select",
    )[0];
    const original = select.value;
    fireEvent.change(select, { target: { value: original === "C" ? "SS" : "C" } });
    fireEvent.change(select, { target: { value: original } });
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
    expect(Object.keys(updateTeam.mock.calls[0][1])).toEqual(["roster"]);
  });

  it("saves the roster after a player was added and removed again", async () => {
    show(team);
    const removeButtons = () => screen.getAllByRole("button", { name: /^remove player/i });
    const count = removeButtons().length;
    fireEvent.click(screen.getByTestId("custom-team-add-pitcher-button"));
    fireEvent.click(removeButtons().at(-1)!);
    expect(removeButtons()).toHaveLength(count);
    fireEvent.click(swatch("main", "Teal"));
    await save();
    expect(Object.keys(updateTeam.mock.calls[0][1])).toEqual(["colors", "roster"]);
  });

  it("explains in plain words why a locked team's roster was not saved", async () => {
    updateTeam.mockRejectedValue(new CustomTeamLockedError("ct_a"));
    show(team);
    await save();
    expect(screen.getByRole("alert").textContent).toContain(
      "change only its colors, logo or jersey",
    );
  });

  it("does not save colors that nobody picked", async () => {
    show(team);
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", { roster: expect.any(Object) });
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

  it.each([
    ["Yellow", true],
    ["Purple", false],
  ])("says whether a %s main color stays off the road jersey", (main, gray) => {
    show({ ...team, colors: { primary: "#9d1c2b", secondary: "#f0b323" } });
    fireEvent.click(swatch("main", main));
    expect(screen.queryByText(/road jersey is gray/) !== null).toBe(gray);
  });

  it("creates a new team under the id whose automatic colors it showed", async () => {
    show();
    fireEvent.click(screen.getByTestId("custom-team-regenerate-defaults-button"));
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
    fireEvent.click(screen.getByTestId("custom-team-regenerate-defaults-button"));
    await save();
    expect(createTeam.mock.calls[0][0].colors.primary).toBe("#e45c96");
  });
});
