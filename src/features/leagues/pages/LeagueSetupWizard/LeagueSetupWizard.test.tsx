import "fake-indexeddb/auto";

import { makeInitialState, saveWizardState } from "@feat/leagues/wizard/wizardReducer";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";

import LeagueSetupWizard from "./index";

const deletedElsewhere = vi.hoisted(() => new Set<string>());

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

const insertTeam = (id: string, name: string) =>
  db.teams.insert({
    id,
    name,
    nameLowercase: name.toLowerCase(),
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    metadata: {},
  });

const openWizard = (step: 2 | 6) => {
  saveWizardState({
    ...makeInitialState(),
    step,
    selectedTeamIds: ["ct_here", "ct_gone"],
    userCustomTeamId: "ct_here",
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

    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByRole("button", { name: "← Back" }));
    expect(screen.getByRole("checkbox", { name: "Gone" })).not.toBeChecked();
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByTestId("wizard-next-button"));
    await act(async () => fireEvent.click(screen.getByTestId("create-season-button")));

    expect(await screen.findByTestId("season", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(await db.seasons.find().exec()).toHaveLength(1);
  });
});
