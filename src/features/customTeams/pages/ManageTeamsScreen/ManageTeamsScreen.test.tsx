import * as React from "react";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(() => ({
    teams: [],
    loading: false,
    deleteTeam: vi.fn(),
    refresh: vi.fn(),
    createTeam: vi.fn(),
    updateTeam: vi.fn(),
  })),
}));

vi.mock("../../components/CustomTeamEditor", () => ({
  default: ({
    onCancel,
    onLeave,
    onSave,
  }: Record<"onCancel" | "onLeave" | "onSave", () => void>) => (
    <div data-testid="custom-team-editor">
      <button onClick={onLeave}>All teams</button>
      <button onClick={onSave}>Save</button>
      <button onClick={onCancel}>Cancel</button>
    </div>
  ),
}));

import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";

import type { TeamWithRoster } from "@storage/types";

import ManageTeamsScreen from "./index";

/** Renders ManageTeamsScreen inside a MemoryRouter with the teams routes set up. */
function renderAt(path = "/teams", props: { onBack?: () => void; hasActiveGame?: boolean } = {}) {
  const onBack = props.onBack ?? vi.fn();
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/teams" element={<ManageTeamsScreen onBack={onBack} {...props} />} />
        <Route path="/teams/new" element={<ManageTeamsScreen onBack={onBack} {...props} />} />
        <Route
          path="/teams/:teamId/edit"
          element={<ManageTeamsScreen onBack={onBack} {...props} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ManageTeamsScreen", () => {
  it("renders the manage teams screen", () => {
    renderAt("/teams");
    expect(screen.getByTestId("manage-teams-screen")).toBeInTheDocument();
  });

  it("shows the Back to Home button", () => {
    renderAt("/teams");
    expect(screen.getByTestId("manage-teams-back-button")).toBeInTheDocument();
  });

  it("calls onBack when back button is clicked", () => {
    const onBack = vi.fn();
    renderAt("/teams", { onBack });
    fireEvent.click(screen.getByTestId("manage-teams-back-button"));
    expect(onBack).toHaveBeenCalled();
  });

  it("shows empty state when no teams exist", () => {
    renderAt("/teams");
    expect(screen.getByText(/no custom teams yet/i)).toBeInTheDocument();
  });

  it("shows Create New Team button", () => {
    renderAt("/teams");
    expect(screen.getByTestId("manage-teams-create-button")).toBeInTheDocument();
  });

  it("shows the editor shell when Create New Team is clicked", () => {
    renderAt("/teams");
    fireEvent.click(screen.getByTestId("manage-teams-create-button"));
    expect(screen.getByTestId("manage-teams-editor-shell")).toBeInTheDocument();
    expect(screen.getByTestId("custom-team-editor")).toBeInTheDocument();
  });

  it("returns to list view when editor Cancel is clicked", () => {
    renderAt("/teams");
    fireEvent.click(screen.getByTestId("manage-teams-create-button"));
    expect(screen.getByTestId("manage-teams-editor-shell")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(screen.getByTestId("manage-teams-screen")).toBeInTheDocument();
  });

  it("returns to list view when editor Save is clicked", () => {
    renderAt("/teams");
    fireEvent.click(screen.getByTestId("manage-teams-create-button"));
    fireEvent.click(screen.getByRole("button", { name: /^save/i }));
    expect(screen.getByTestId("manage-teams-screen")).toBeInTheDocument();
  });

  it("shows the editor shell at /teams/new directly", () => {
    renderAt("/teams/new");
    expect(screen.getByTestId("manage-teams-editor-shell")).toBeInTheDocument();
    expect(screen.getByTestId("custom-team-editor")).toBeInTheDocument();
  });

  it("shows the editor shell at /teams/:id/edit directly", () => {
    vi.mocked(useCustomTeams).mockReturnValueOnce({
      teams: [
        {
          id: "some-team-id",
          name: "Test Team",
          roster: { schemaVersion: 1, lineup: [], pitchers: [], bench: [] },
          abbreviation: "TST",
          city: "Testville",
        } as unknown as TeamWithRoster,
      ],
      loading: false,
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
    });
    renderAt("/teams/some-team-id/edit");
    expect(screen.getByTestId("manage-teams-editor-shell")).toBeInTheDocument();
    expect(screen.getByTestId("custom-team-editor")).toBeInTheDocument();
  });

  it("shows info banner when hasActiveGame is true", () => {
    renderAt("/teams", { hasActiveGame: true });
    expect(screen.getByText(/changes to saved teams apply to future games/i)).toBeInTheDocument();
  });

  it("does NOT show info banner when hasActiveGame is false", () => {
    renderAt("/teams", { hasActiveGame: false });
    expect(
      screen.queryByText(/changes to saved teams apply to future games/i),
    ).not.toBeInTheDocument();
  });

  it("shows loading state when editing and teams are still loading", () => {
    vi.mocked(useCustomTeams).mockReturnValueOnce({
      teams: [],
      loading: true,
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
    });
    renderAt("/teams/some-team-id/edit");
    expect(screen.getByText(/loading team/i)).toBeInTheDocument();
    expect(screen.queryByTestId("custom-team-editor")).not.toBeInTheDocument();
  });

  it("shows not-found state at /teams/:id/edit when team does not exist", () => {
    vi.mocked(useCustomTeams).mockReturnValueOnce({
      teams: [],
      loading: false,
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
    });
    renderAt("/teams/nonexistent-id/edit");
    expect(screen.getByText(/team not found/i)).toBeInTheDocument();
    expect(screen.queryByTestId("custom-team-editor")).not.toBeInTheDocument();
  });

  it("goes back to the list when the editor is left", () => {
    renderAt("/teams");
    fireEvent.click(screen.getByTestId("manage-teams-create-button"));
    fireEvent.click(screen.getByRole("button", { name: "All teams" }));
    expect(screen.getByTestId("manage-teams-screen")).toBeInTheDocument();
    expect(screen.queryByTestId("custom-team-editor")).toBeNull();
  });
});

describe("ManageTeamsScreen — local team management", () => {
  const sampleTeam = {
    id: "ct_sample",
    name: "Sample Team",
    abbreviation: "SAM",
    roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
    metadata: { archived: false },
    schemaVersion: 1,
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
  } as unknown as TeamWithRoster;

  it("keeps local team actions without exposing JSON import/export controls", () => {
    vi.mocked(useCustomTeams).mockReturnValueOnce({
      teams: [sampleTeam],
      loading: false,
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
    });
    renderAt("/teams");
    expect(screen.getByTestId("team-portability-notice")).toHaveTextContent(
      "Your custom teams remain saved on this device. Importing and exporting teams are currently unavailable.",
    );
    expect(screen.getByTestId("custom-team-edit-button")).toBeInTheDocument();
    expect(screen.getByTestId("custom-team-delete-button")).toBeInTheDocument();
    expect(screen.getByTestId("custom-team-career-stats-button")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /import|export/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /paste/i })).toBeNull();
    expect(screen.queryByRole("textbox", { name: /paste teams json/i })).toBeNull();
    expect(screen.queryByTestId("import-teams-file-input")).not.toBeInTheDocument();
  });
});

it("searches across pages and starts a new search on the first page", () => {
  const teams = Array.from(
    { length: 17 },
    (_, i) =>
      ({
        id: `club-${i}`,
        name: `Birds ${i}`,
        city: "Hudson",
        abbreviation: `T${i}`,
        roster: { lineup: [], pitchers: [], bench: [] },
      }) as unknown as TeamWithRoster,
  );
  vi.mocked(useCustomTeams).mockReturnValue({
    teams,
    loading: false,
    deleteTeam: vi.fn(),
    refresh: vi.fn(),
    createTeam: vi.fn(),
    updateTeam: vi.fn(),
  });
  renderAt("/teams");
  expect(screen.getAllByTestId("custom-team-list-item")).toHaveLength(8);
  fireEvent.click(screen.getByRole("button", { name: /Next/ }));
  expect(screen.getByText("2 of 3")).toBeVisible();
  const field = screen.getByRole("searchbox", { name: "Find a team" });
  fireEvent.change(field, { target: { value: " t16 " } });
  expect(screen.getAllByTestId("custom-team-list-item")).toHaveLength(1);
  expect(screen.getByText(/Birds 16/)).toBeVisible();
  fireEvent.change(field, { target: { value: "" } });
  expect(screen.getByText("1 of 3")).toBeVisible();
});

describe("ManageTeamsScreen — deleting", () => {
  it("says why a team of the active season is not deleted", async () => {
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [
        {
          id: "ct_1",
          name: "Rockets",
          roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
        } as unknown as TeamWithRoster,
      ],
      loading: false,
      deleteTeam: vi.fn().mockRejectedValue(new CustomTeamLockedError("ct_1")),
      refresh: vi.fn(),
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
    });
    renderAt("/teams");
    fireEvent.click(screen.getByTestId("custom-team-delete-button"));
    fireEvent.click(screen.getByTestId("confirm-window-go-ahead"));
    expect(await screen.findByRole("alert")).toHaveTextContent(/playing in a league right now/);
  });
});
