import { canRun3D } from "@blipit/broadcast/support";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type * as React from "react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { makeTeam } from "@test/helpers/customTeams";
import { click, openLook, renderEditor, save } from "@test/helpers/teamEditor";

import { generateDefaultCustomTeamDraft } from "../../generation/generateDefaultTeam";
import { editorReducer, editorStateToCreateInput, initEditorState } from "./editorState";

vi.mock("@blipit/broadcast/support", () => ({ canRun3D: vi.fn(() => false) }));
vi.mock("@blipit/broadcast/components/UniformModel", () => ({
  default: ({ children: _, ...props }: { children: React.ReactNode }) => (
    <output data-testid="uniform-model">{JSON.stringify(props)}</output>
  ),
}));
vi.unmock("@feat/teamLogos/hooks/useLogoArt");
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
  openLook("jersey");
};

const row = (name: "front" | "stripes") => screen.getByTestId(`ct-jersey-${name}`);
const option = (name: "front" | "stripes", label: string) =>
  within(row(name)).getByRole<HTMLInputElement>("radio", { name: label });
const reset = () => screen.getByTestId("jersey-reset");
/** What is on the chest. The letter on the cap comes after it. */
const picture = (site: "home" | "road") => {
  const [chest, cap] = screen.getByTestId(`uniform-${site}`).querySelectorAll("image");
  return cap && chest.getAttribute("href");
};
const stripesOn = (site: "home" | "road") =>
  screen
    .getByTestId(`uniform-${site}`)
    .querySelector("[data-stripes]")
    ?.getAttribute("data-stripes");

describe("the jerseys in the team editor", () => {
  // Loading the drawings for the first time can take longer than a test waits.
  beforeAll(() => import("@feat/teamLogos/art"));

  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.mocked(canRun3D).mockReturnValue(false);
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

  it("start with the hat logo and automatic stripes", async () => {
    show({ ...team, colors: { primary: "#9d1c2b", secondary: "#ffffff" } });
    expect(option("front", "Hat logo").checked).toBe(true);
    expect(option("stripes", "Automatic").checked).toBe(true);
    expect(row("stripes").textContent).toMatch(/Automatic \(.+\)/);
    expect(reset().getAttribute("aria-disabled")).toBe("true");
    await waitFor(() => expect(picture("home")).toMatch(/^data:image\/svg/));
    const cloth = (site: "home" | "road") =>
      screen.getByTestId(`uniform-${site}`).querySelector("[data-jersey]")?.getAttribute("fill");
    expect(cloth("home")).toBe("#e9e8e4");
    expect(cloth("road")).toBe("#9d1c2b");
  });

  it("have the cap's own letter beside them until the logo is taken off", async () => {
    show(team);
    const cap = () => screen.getByTestId("uniform-home").querySelectorAll("image").length;
    await waitFor(() => expect(cap(), "cap and chest").toBe(2));
    openLook("mascot");
    click("logo-on-uniforms");
    expect(cap()).toBe(0);
  });

  it("show the picked front and stripes, and save only those", async () => {
    show(team);
    await waitFor(() => expect(picture("home")).toBeTruthy());
    const hatLogo = picture("home");
    fireEvent.click(option("front", "Big mascot"));
    expect(picture("home")).not.toBe(hatLogo);
    fireEvent.click(option("front", "Short name"));
    expect(picture("home")).toBeUndefined();
    expect(screen.getByTestId("uniform-home").textContent).toContain("EAG");
    fireEvent.click(option("stripes", "None"));
    expect(stripesOn("home")).toBe("none");
    await save();
    const jersey = { front: "shortName", stripes: "none" };
    expect(updateTeam).toHaveBeenCalledWith("ct_a", { jersey });
  });

  it("say that pinstripes stay home", () => {
    show(team);
    const note = /Only the home jersey has pinstripes/;
    fireEvent.click(option("stripes", "Down the front"));
    expect(screen.queryByText(note)).toBeNull();
    fireEvent.click(option("stripes", "Pinstripes"));
    expect(screen.getByText(note)).toBeTruthy();
    expect([stripesOn("home"), stripesOn("road")]).toEqual(["pinstripes", "sleeves"]);
  });

  it("go back to the automatic jersey, which can be undone", async () => {
    show({ ...team, jersey: { front: "smallMascot", stripes: "pinstripes" } });
    expect(option("front", "Small mascot").checked).toBe(true);
    fireEvent.click(reset());
    expect(option("front", "Hat logo").checked).toBe(true);
    expect(option("stripes", "Automatic").checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(option("front", "Small mascot").checked).toBe(true);
    expect(option("stripes", "Pinstripes").checked).toBe(true);
    fireEvent.click(reset());
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", { jersey: null });
  });

  it("forget what could be undone once something else is picked", () => {
    show({ ...team, jersey: { front: "smallMascot" } });
    fireEvent.click(reset());
    fireEvent.click(option("front", "Big mascot"));
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    fireEvent.click(reset());
    fireEvent.click(reset());
    expect(option("front", "Big mascot").checked).toBe(true);
  });

  it("have the short name for a team with plain caps, until a front is picked", async () => {
    show({ ...team, logo: { hiddenOnUniforms: true } });
    expect(option("front", "Short name").checked).toBe(true);
    fireEvent.click(option("front", "Hat logo"));
    expect(option("front", "Hat logo").checked).toBe(true);
    await save();
    expect(updateTeam).toHaveBeenCalledWith("ct_a", { jersey: { front: "hatLogo" } });
  });

  it("are still there after the page is opened again without saving", () => {
    show(team);
    fireEvent.click(option("front", "Big mascot"));
    cleanup();
    show(team);
    expect(option("front", "Big mascot").checked).toBe(true);
  });

  it("go to the 3D players and to a new team", async () => {
    vi.mocked(canRun3D).mockReturnValue(true);
    show();
    fireEvent.click(option("front", "Big mascot"));
    const model = JSON.parse((await screen.findByTestId("uniform-model")).textContent!);
    expect(model.logo.jersey).toEqual({ front: "bigMascot" });
    await save();
    expect(createTeam.mock.calls[0][0].jersey).toEqual({ front: "bigMascot" });
  });
});
