import { quickStart } from "@feat/league/storage/leagueStore";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, expect, it, vi } from "vitest";

import { makeInitialState, saveWizardState } from "../../wizard/wizardReducer";
import LeagueSetupWizard from "./index";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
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

it("allows the same valid review to be retried after season creation fails", async () => {
  saveWizardState({ ...makeInitialState(), teamMode: "allAutogen", step: 6 });
  const mockQuickStart = vi.mocked(quickStart);
  mockQuickStart.mockRejectedValueOnce(new Error("Temporary write error"));
  mockQuickStart.mockResolvedValueOnce({ id: "s_retry" } as Awaited<ReturnType<typeof quickStart>>);
  render(
    <MemoryRouter initialEntries={["/leagues/new"]}>
      <Routes>
        <Route path="/leagues/new" element={<LeagueSetupWizard />} />
        <Route path="/leagues/:id" element={<div>Season created</div>} />
      </Routes>
    </MemoryRouter>,
  );
  const create = await screen.findByRole("button", { name: "Create Season" });
  await userEvent.click(create);
  await screen.findByText(/Temporary write error/);
  expect(create).toBeEnabled();
  await userEvent.click(create);
  await screen.findByText("Season created");
  expect(mockQuickStart).toHaveBeenCalledTimes(2);
  await waitFor(() => expect(sessionStorage.getItem("league_wizard_v1")).toBeNull());
});
