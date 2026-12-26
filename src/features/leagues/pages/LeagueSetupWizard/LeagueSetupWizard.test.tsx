import "fake-indexeddb/auto";

import { divisionsOf, FOUR_TEAM_FORMAT } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { writePlayerRecords } from "@feat/customTeams/storage/customTeamPlayerDocs";
import type { SeasonRecord } from "@feat/league/storage/types";
import {
  makeInitialState,
  saveWizardState,
  type WizardState,
} from "@feat/leagues/wizard/wizardReducer";
import { sendEvent } from "@shared/utils/analytics";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { TeamWithRoster } from "@storage/types";
import { rosterOf } from "@test/helpers/customTeams";
import { createTestDb } from "@test/helpers/db";

import LeagueSetupWizard from "./index";

const deletedElsewhere = vi.hoisted(() => new Set<string>());

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));
// Another tab may delete a team without this one hearing of it.
vi.mock("@feat/league/storage/storedTeams", async (importOriginal) => {
  const original = await importOriginal<typeof import("@feat/league/storage/storedTeams")>();
  return {
    ...original,
    storedTeamIds: async (...args: Parameters<typeof original.storedTeamIds>) => {
      const ids = await original.storedTeamIds(...args);
      deletedElsewhere.forEach((id) => ids.delete(id));
      return ids;
    },
  };
});

let db: BallgameDb;

/** A team of 26, unless `pitchers` leaves it with fewer. */
const insertTeam = async (id: string, name: string, pitchers = 13) => {
  await db.teams.insert({
    id,
    name,
    nameLowercase: name.toLowerCase(),
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: {},
  });
  await writePlayerRecords(db, id, rosterOf(id, pitchers));
};

const openWizard = (step: WizardState["step"], changes: Partial<WizardState> = {}) => {
  saveWizardState({
    ...makeInitialState(),
    step,
    selectedTeamIds: ["ct_here", "ct_gone"],
    managedTeam: { kind: "own", teamId: "ct_here" },
    ...changes,
  });
  const router = createMemoryRouter([
    { path: "/", element: <LeagueSetupWizard /> },
    { path: "/leagues/:seasonId", element: <div data-testid="season" /> },
  ]);
  render(<RouterProvider router={router} />);
};

const chosen = () => JSON.parse(sessionStorage.getItem("league_wizard_v1") ?? "{}").selectedTeamIds;

beforeEach(async () => {
  // Other test files replace this with one that opens nothing, and leave it so.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  sessionStorage.clear();
  deletedElsewhere.clear();
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  await insertTeam("ct_here", "Here");
});

afterEach(async () => {
  await db.close();
});

const options = () => within(screen.getByTestId("managed-team-options")).getAllByRole("radio");

const insertRunningSeason = (name: string, teamIds: string[]) =>
  db.seasons.insert({
    id: `s_${name}`,
    name,
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [{ id: "lg", name: "League", teamIds, dhEnabled: true }],
    currentGameDay: 0,
    rulesetVersion: 1,
  });

describe("LeagueSetupWizard, while another league plays", () => {
  it("shows which team is taken and by which league, and can't choose it", async () => {
    await insertTeam("ct_free", "Free");
    await insertRunningSeason("Coast League", ["ct_here"]);
    openWizard(2, { selectedTeamIds: ["ct_free", "ct_here"] });

    const taken = await screen.findByRole("checkbox", { name: "Here Playing in Coast League" });
    expect(taken).toBeDisabled();
    const all = screen.getAllByRole("checkbox");
    expect(all.map((box) => box.closest("label")?.textContent?.trim())).toEqual([
      "Free",
      expect.stringMatching(/^Here/),
    ]);
    expect(all[0]).toBeEnabled();
    await waitFor(() => expect(chosen()).toEqual(["ct_free"]));
    expect(taken).not.toBeChecked();
  });

  it("starts a second league, with a name that isn't taken", async () => {
    await insertRunningSeason("New League", ["ct_elsewhere"]);
    openWizard(6, { selectedTeamIds: ["ct_here"] });
    await waitFor(() =>
      expect(screen.getByTestId("season-name-field")).toHaveAttribute(
        "placeholder",
        "New League 2",
      ),
    );
    await act(async () => fireEvent.click(screen.getByTestId("create-season-button")));

    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
    const names = (await db.seasons.find({ selector: { status: "active" } }).exec()).map(
      ({ name }) => name,
    );
    expect(names.sort()).toEqual(["New League", "New League 2"]);
  });

  it("generates no teams for a league that a team has just been taken from", async () => {
    openWizard(6, { selectedTeamIds: ["ct_here"] });
    await screen.findByTestId("create-season-button");
    // Let the first look at the stored teams pass, then take the team as another tab would.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
      await insertRunningSeason("Coast League", ["ct_here"]);
      fireEvent.click(screen.getByTestId("create-season-button"));
    });

    expect(await screen.findByText(/Here \(Coast League\)/)).toBeVisible();
    expect(await db.teams.find().exec()).toHaveLength(1);
    expect(await db.seasons.find().exec()).toHaveLength(1);
  });
});

describe("LeagueSetupWizard, when a chosen team is short of players", () => {
  const create = async () => fireEvent.click(await screen.findByTestId("create-season-button"));
  const pitchersOfHere = async () => {
    const [here] = await db.seasonTeams.find({ selector: { customTeamId: "ct_short" } }).exec();
    return (here.rosterSnapshot as unknown as TeamWithRoster["roster"]).pitchers.length;
  };

  beforeEach(async () => {
    await insertTeam("ct_short", "Shorties", 4);
    openWizard(6, { selectedTeamIds: ["ct_short"], managedTeam: { kind: "nobody" } });
  });

  it("asks before the league is made, and fills the team for good", async () => {
    await create();
    const dialog = await screen.findByRole("alertdialog", { name: "Some rosters are short" });
    expect(dialog).toHaveAccessibleDescription(/^Your team has fewer than 26 players, so its/);
    expect(await db.seasons.find().exec()).toHaveLength(0);

    fireEvent.click(within(dialog).getByRole("button", { name: "Fill every roster" }));
    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(await pitchersOfHere()).toBe(13);
    expect(await db.players.find({ selector: { teamId: "ct_short" } }).exec()).toHaveLength(26);
  });

  it("makes no league and no teams when the player goes back to the setup", async () => {
    await create();
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(screen.getByTestId("create-season-button")).toBeEnabled();
    expect(await db.seasons.find().exec()).toHaveLength(0);
    expect((await db.teams.find().exec()).filter(({ autogen }) => autogen)).toHaveLength(0);
    expect(await db.players.find({ selector: { teamId: "ct_short" } }).exec()).toHaveLength(17);
  });
});

describe("LeagueSetupWizard, when a chosen team is gone", () => {
  it("drops a team that was deleted before the setup was opened again", async () => {
    openWizard(2);
    expect(await screen.findByRole("checkbox", { name: "Here" })).toBeChecked();
    await waitFor(() => expect(chosen()).toEqual(["ct_here"]));
  });

  it("refuses the season, stores nothing, and can be put right", async () => {
    await insertTeam("ct_gone", "Gone");
    deletedElsewhere.add("ct_gone");
    openWizard(6);
    fireEvent.click(await screen.findByTestId("create-season-button"));

    expect(await screen.findByText(/One of the chosen teams no longer exists/)).toBeVisible();
    expect(await db.teams.find().exec()).toHaveLength(2);
    expect(await db.seasons.find().exec()).toHaveLength(0);
    await waitFor(() => expect(chosen()).toEqual(["ct_here"]));

    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByRole("checkbox", { name: "Gone" })).not.toBeChecked();
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    await act(async () => fireEvent.click(screen.getByTestId("create-season-button")));

    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(await db.seasons.find().exec()).toHaveLength(1);
  });
});

describe("LeagueSetupWizard, team parity", () => {
  it("says what the slider gives", async () => {
    openWizard(2);
    const slider = await screen.findByRole("slider", { name: "Team parity" });
    expect(slider).toHaveAttribute("aria-valuetext", "Balanced");
    fireEvent.change(slider, { target: { value: "40" } });
    expect(screen.getByText("Team parity (Uneven)")).toBeVisible();
    fireEvent.change(slider, { target: { value: "0" } });
    expect(screen.getByText("Team parity (Lopsided)")).toBeVisible();
    fireEvent.change(slider, { target: { value: "100" } });
    expect(screen.getByText("Team parity (Balanced)")).toBeVisible();
  });

  it.each(["allAutogen", "mixed"] as const)(
    "makes balanced teams at the Balanced end with %s",
    async (teamMode) => {
      openWizard(6, {
        teamMode,
        autogenParity: 100,
        selectedTeamIds: ["ct_here"],
        managedTeam: { kind: "nobody" },
      });
      const create = await screen.findByTestId("create-season-button");
      await act(async () => fireEvent.click(create));

      expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
      const generated = (await db.teams.find().exec()).filter((team) => team.autogen);
      expect(generated).toHaveLength(teamMode === "mixed" ? 7 : 8);
      expect(generated.map((team) => team.autogen!.parity)).toEqual(
        generated.map(() => "balanced"),
      );
    },
  );
});

describe("LeagueSetupWizard, the playoffs", () => {
  it.each(["allAutogen", "mixed"] as const)("can be four teams with %s", async (teamMode) => {
    const setup = {
      teamMode,
      selectedTeamIds: ["ct_here"],
      managedTeam: { kind: "nobody" },
    } as const;
    openWizard(1, { ...setup, selectedTeamIds: [...setup.selectedTeamIds] });
    expect(await screen.findByRole("radio", { name: "The final" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "Four-team playoffs" }));
    expect(screen.getByText(/^The top four play two semifinals/)).toBeInTheDocument();
    for (let step = 0; step < 3; step++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(screen.getByText("Four-team playoffs")).toBeInTheDocument();

    await act(async () => fireEvent.click(screen.getByTestId("create-season-button")));
    await screen.findByTestId("season", {}, { timeout: 10_000 });
    const [season] = await db.seasons.find().exec();
    expect(season.playoffFormat).toBe(FOUR_TEAM_FORMAT);
  });
});

describe("LeagueSetupWizard, the team to manage", () => {
  const labels = () => options().map((radio) => radio.closest("label")!.textContent);
  const createSeason = async () => {
    await act(async () => fireEvent.click(screen.getByTestId("create-season-button")));
    await screen.findByTestId("season", {}, { timeout: 10_000 });
    const [season] = await db.seasons.find().exec();
    expect(season.leagues[0].dhEnabled).toBe(true);
    const managed = season.userCustomTeamId;
    return managed ? db.teams.findOne(managed).exec() : null;
  };

  it.each([
    ["allAutogen", [], 8],
    ["mixed", ["ct_here"], 7],
  ] as const)("can be a generated one, with %s", async (teamMode, selectedTeamIds, count) => {
    openWizard(6, { teamMode, selectedTeamIds: [...selectedTeamIds], managedTeam: null });
    await screen.findByRole("radio", { name: "Nobody, just watch" });
    expect(screen.getByTestId("create-season-button")).toBeDisabled();
    expect(options()).toHaveLength(selectedTeamIds.length + count + 1);

    const last = selectedTeamIds.length + count - 1;
    const name = labels()[last];
    fireEvent.click(options()[last]);
    vi.mocked(sendEvent).mockClear();
    const team = await createSeason();
    expect(vi.mocked(sendEvent).mock.calls).toEqual([
      [
        "league_started",
        {
          teams: 8,
          games: expect.any(Number),
          managed: "yes",
          how: teamMode === "allAutogen" ? "generated" : "picked",
        },
      ],
    ]);
    expect(`${team!.city} ${team!.name}`).toBe(name);
    expect(team!.autogen).toBeTruthy();
  });

  it("goes by the name it will get when an earlier season has the same team", async () => {
    openWizard(6, { teamMode: "allAutogen", selectedTeamIds: [], managedTeam: null });
    await screen.findByRole("radio", { name: "Nobody, just watch" });
    const first = labels()[0]!;
    const [city, ...name] = first.split(" ");
    cleanup();
    await insertTeam("ct_old", name.join(" "));
    await (await db.teams.findOne("ct_old").exec())!.patch({ city });

    const state = JSON.parse(sessionStorage.getItem("league_wizard_v1")!);
    openWizard(6, state);
    fireEvent.click(await screen.findByRole("radio", { name: `${first} 2` }));
    expect((await createSeason())!.name).toBe(`${name.join(" ")} 2`);
  });

  it("can be nobody", async () => {
    openWizard(6, { teamMode: "allAutogen", selectedTeamIds: [], managedTeam: null });
    fireEvent.click(await screen.findByRole("radio", { name: "Nobody, just watch" }));
    expect(await createSeason()).toBeNull();
  });

  it("is asked right after the seed, without a designated hitter step", async () => {
    openWizard(2, { teamMode: "allAutogen", selectedTeamIds: [], managedTeam: null });
    fireEvent.click(await screen.findByTestId("wizard-next-button"));
    expect(screen.getByTestId("master-seed-input")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(options()).toHaveLength(9);
    // As a word: the random seed on this page can have the two letters in it.
    expect(screen.queryByText(/\bDH\b|Designated/)).toBeNull();
  });
});

describe("LeagueSetupWizard, the season's length", () => {
  it("tracks the chosen format and can go back without clearing it", async () => {
    openWizard(1, { teamMode: "allAutogen", selectedTeamIds: [], managedTeam: null });
    const progress = await screen.findByRole("list", { name: /step 1 of 4, Format/ });
    expect(within(progress).queryByText("Divisions")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "16 teams" }));
    expect(progress).toHaveAccessibleName(/step 1 of 5/);
    expect(within(progress).getByText("Divisions")).toBeVisible();
    fireEvent.click(screen.getByTestId("wizard-next-button"));
    fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(within(progress).getByText("Seed")).toHaveAttribute("aria-current", "step");
    fireEvent.click(within(progress).getByRole("button", { name: "Format" }));
    expect(screen.getByRole("radio", { name: "16 teams" })).toBeChecked();
  });

  it("creates a season of the chosen length, and says so on the way", async () => {
    openWizard(1, {
      teamMode: "allAutogen",
      selectedTeamIds: [],
      managedTeam: { kind: "nobody" },
    });
    expect(await screen.findByRole("radio", { name: "14 games" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "42 games" }));
    expect(screen.getByRole("radio", { name: "42 games" })).toBeChecked();
    expect(screen.getByText("168 games in all.")).toBeVisible();

    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(screen.getByText("8 teams, 42 games each")).toBeVisible();
    fireEvent.click(screen.getByTestId("create-season-button"));
    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();

    expect((await db.seasons.findOne().exec())!.toJSON()).toMatchObject({
      preset: "mini",
      seasonLength: "marathon",
    });
    expect(await db.seasonGames.find().exec()).toHaveLength(168);
  });

  it("creates a season of 16 teams in two leagues", async () => {
    openWizard(1, { teamMode: "allAutogen", selectedTeamIds: [], managedTeam: null });
    fireEvent.click(await screen.findByRole("radio", { name: "16 teams" }));
    expect(screen.getByRole("radio", { name: "60 games" })).toBeChecked();
    expect(screen.queryByRole("radio", { name: "42 games" })).toBeNull();
    expect(screen.getByText("480 games in all.")).toBeVisible();

    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(screen.getByText("16 teams, 60 games each")).toBeVisible();
    expect(screen.getByText("West League: North Division, South Division")).toBeVisible();
    expect(options()).toHaveLength(17);
    const label = options()[11].closest("label")!.textContent;
    fireEvent.click(options()[11]);
    fireEvent.click(screen.getByTestId("create-season-button"));
    expect(await screen.findByTestId("season", {}, { timeout: 20_000 })).toBeInTheDocument();

    const season = (await db.seasons.findOne().exec())!.toJSON();
    const managed = (await db.teams.findOne(season.userCustomTeamId!).exec())!;
    expect(`${managed.city} ${managed.name}`).toBe(label);
    expect(await db.seasonGames.find().exec()).toHaveLength(480);
  });

  it("goes back to eight teams, and asks again who to manage", async () => {
    openWizard(1, {
      preset: "standard",
      seasonLength: "standard",
      teamMode: "allAutogen",
      selectedTeamIds: [],
      managedTeam: { kind: "generated", index: 12 },
    });
    fireEvent.click(await screen.findByRole("radio", { name: "8 teams" }));
    expect(screen.getByRole("radio", { name: "14 games" })).toBeChecked();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(options()).toHaveLength(9);
    expect(screen.getByTestId("create-season-button")).toBeDisabled();
  });

  it("keeps the length with the player's own teams", async () => {
    openWizard(6, { seasonLength: "standard", selectedTeamIds: ["ct_here"] });
    fireEvent.click(await screen.findByTestId("create-season-button"));
    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(await db.seasonGames.find().exec()).toHaveLength(112);
  });
});

describe("LeagueSetupWizard, divisions", () => {
  const openDivisions = (changes: Partial<WizardState> = {}) =>
    openWizard(3, {
      preset: "standard",
      seasonLength: "standard",
      selectedTeamIds: ["ct_here"],
      managedTeam: { kind: "nobody" },
      ...changes,
    });
  const teamsIn = (league: string, division: string) =>
    within(
      within(screen.getByRole("group", { name: league })).getByRole("group", { name: division }),
    ).getAllByRole("button");
  const namesIn = (league: string, division: string) =>
    teamsIn(league, division).map((button) => button.textContent);
  const status = () => screen.getByTestId("division-swap-status").textContent;
  const rename = (label: string, value: string) =>
    fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });

  it("swaps two teams, and creates the season with them and the new names", async () => {
    openDivisions();
    await screen.findByRole("button", { name: "Here" });
    const [first] = teamsIn("East League", "North Division");
    const [last] = teamsIn("West League", "South Division");
    const [firstName, lastName] = [first.textContent, last.textContent];

    fireEvent.click(first);
    expect(first).toHaveAttribute("aria-pressed", "true");
    expect(status()).toBe(`${firstName}: now pick a team from another division.`);
    fireEvent.click(last);
    expect(status()).toBe(`${firstName} and ${lastName} traded places.`);
    expect(first).toHaveTextContent(lastName!);
    expect(last).toHaveTextContent(firstName!);
    expect(screen.queryByRole("button", { pressed: true })).toBeNull();

    rename("Name of league 1", "Coast");
    rename("Name of division 1 in league 1", "Harbor");
    const harbor = namesIn("Coast", "Harbor");
    expect(harbor).toHaveLength(4);

    fireEvent.click(screen.getByTestId("wizard-next-button"));
    expect(screen.getByText("Coast: Harbor, South Division")).toBeVisible();
    fireEvent.click(screen.getByTestId("create-season-button"));
    expect(await screen.findByTestId("season", {}, { timeout: 20_000 })).toBeInTheDocument();

    const [division] = divisionsOf((await db.seasons.findOne().exec())!.toJSON() as SeasonRecord);
    expect(division.name).toBe("Harbor");
    const teams = await db.teams.findByIds(division.teamIds).exec();
    const stored = division.teamIds.map((id) => customTeamToDisplayName(teams.get(id)!));
    expect(stored).toEqual(harbor);
  });

  it("lets go of a team, and picks another of the same division instead", async () => {
    openDivisions();
    await screen.findByRole("button", { name: "Here" });
    const before = namesIn("East League", "North Division");
    const [first, second] = teamsIn("East League", "North Division");
    fireEvent.click(first);
    fireEvent.click(second);
    expect(first).toHaveAttribute("aria-pressed", "false");
    expect(second).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(second);
    expect(second).toHaveAttribute("aria-pressed", "false");
    expect(namesIn("East League", "North Division")).toEqual(before);
  });

  it("sends the player back when one of the teams is gone", async () => {
    openDivisions({ teamMode: "handpick" });
    await screen.findByRole("button", { name: "← Back" });
    expect(screen.getByText(/exactly 16 teams \(1 selected\)/)).toHaveTextContent(
      "Go back to Teams",
    );
    expect(screen.queryByTestId("redraw-divisions-button")).toBeNull();
    expect(screen.getByTestId("wizard-next-button")).toBeDisabled();
    for (let i = 0; i < 2; i++) fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(await screen.findByRole("checkbox", { name: "Here" })).toBeChecked();
  });

  it("draws all teams again", async () => {
    openDivisions({ masterSeed: "draw", divisionSetup: { order: null, names: {} } });
    await screen.findByRole("button", { name: "Here" });
    fireEvent.click(screen.getByTestId("redraw-divisions-button"));
    expect(status()).toBe("All teams were drawn again.");
    fireEvent.click(screen.getByTestId("redraw-divisions-button"));
    expect(status()).toBe("All teams were drawn again (2 times).");
    const { divisionSetup } = JSON.parse(sessionStorage.getItem("league_wizard_v1")!);
    expect(divisionSetup.order).toHaveLength(16);
  });

  it("doesn't go on while two leagues share a name", async () => {
    openDivisions();
    await screen.findByRole("button", { name: "Here" });
    rename("Name of league 2", "east league");
    expect(status()).toMatch(/Two leagues can't both be called/);
    expect(screen.getByTestId("wizard-next-button")).toBeDisabled();
    rename("Name of league 2", "");
    expect(screen.getByTestId("wizard-next-button")).toBeEnabled();
    expect(screen.getByPlaceholderText("West League")).toBeVisible();
  });
});
