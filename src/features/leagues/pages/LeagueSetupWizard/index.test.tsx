import { createSeason, quickStart } from "@feat/league/storage/leagueStore";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

import { makeInitialState, saveWizardState } from "../../wizard/wizardReducer";
import LeagueSetupWizard from "./index";

vi.mock("@storage/db", () => ({ getDb: vi.fn(async () => ({})) }));
vi.mock("rxdb/plugins/react", () => ({
  RxDatabaseProvider: ({ children }: { children: React.ReactNode }) => children,
  useLiveRxQuery: () => ({ results: [], loading: false, error: null }),
}));
vi.mock("@feat/league/storage/leagueStore", () => ({
  quickStart: vi.fn(),
  createSeason: vi.fn(),
}));
vi.mock("@shared/components/ModalShell", () => ({
  default: ({ children, footer }: { children: React.ReactNode; footer: React.ReactNode }) => (
    <>
      {children}
      {footer}
    </>
  ),
}));

afterEach(() => {
  sessionStorage.clear();
  vi.resetAllMocks();
});

function renderReview() {
  render(
    <MemoryRouter initialEntries={["/leagues/new"]}>
      <Routes>
        <Route path="/leagues/new" element={<LeagueSetupWizard />} />
        <Route path="/leagues/:id" element={<div>Season created</div>} />
      </Routes>
    </MemoryRouter>,
  );
  return screen.findByRole("button", { name: "Create Season" });
}

it("allows the same valid review to be retried after season creation fails", async () => {
  saveWizardState({ ...makeInitialState(), teamMode: "allAutogen", step: 6 });
  const mockQuickStart = vi.mocked(quickStart);
  mockQuickStart.mockRejectedValueOnce(new Error("Temporary write error"));
  mockQuickStart.mockResolvedValueOnce({ id: "s_retry" } as Awaited<ReturnType<typeof quickStart>>);
  const create = await renderReview();
  await userEvent.click(create);
  await screen.findByText(/Temporary write error/);
  expect(create).toBeEnabled();
  await userEvent.click(create);
  await screen.findByText("Season created");
  expect(mockQuickStart).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(sessionStorage.getItem("league_wizard_v1")).toBeNull());
});

it("submits mixed fill-ins and existing team IDs together for each attempt", async () => {
  const selected = "ct_selected";
  saveWizardState({
    ...makeInitialState(),
    teamMode: "mixed",
    step: 6,
    selectedTeamIds: [selected],
    userCustomTeamId: selected,
  });
  const save = vi.mocked(createSeason);
  save.mockRejectedValueOnce(new Error("Save interrupted"));
  save.mockResolvedValueOnce({ id: "s_mixed" } as Awaited<ReturnType<typeof createSeason>>);
  const create = await renderReview();
  await userEvent.click(create);
  await screen.findByText(/Save interrupted/);
  expect(sessionStorage.getItem("league_wizard_v1")).not.toBeNull();
  await userEvent.click(create);
  await screen.findByText("Season created");
  expect(save).toHaveBeenCalledTimes(2);
  for (const [input] of save.mock.calls) {
    const generated = input.generatedTeams ?? [];
    expect(generated).toHaveLength(7);
    expect(input.userCustomTeamId).toBe(selected);
    expect(input.leagues[0].teamIds).toEqual([selected, ...generated.map(({ id }) => id)]);
  }
  expect(sessionStorage.getItem("league_wizard_v1")).toBeNull();
});
