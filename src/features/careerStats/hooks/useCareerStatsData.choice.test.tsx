import * as React from "react";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { expect, it, vi } from "vitest";

const teams = vi.hoisted(() => ({ loading: true, tell: () => {} }));

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: () => {
    const loading = React.useSyncExternalStore(
      (tell) => {
        teams.tell = tell;
        return () => {};
      },
      () => teams.loading,
    );
    return { teams: [], loading };
  },
}));

vi.mock("@storage/db", () => ({
  getDb: async () => ({
    completedGames: {
      find: () => ({
        $: {
          subscribe: (tell: (docs: unknown[]) => void) => {
            tell([{ toJSON: () => ({ homeTeamId: "z_team", awayTeamId: "a_team" }) }]);
            return { unsubscribe: () => {} };
          },
        },
      }),
    },
  }),
}));

vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: {
    getTeamCareerBattingStats: async () => [],
    getTeamCareerPitchingStats: async () => [],
    getTeamCareerSummary: async () => null,
    getTeamBattingLeaders: async () => ({ hrLeader: null, avgLeader: null, rbiLeader: null }),
    getTeamPitchingLeaders: async () => ({
      eraLeader: null,
      savesLeader: null,
      strikeoutsLeader: null,
    }),
  },
}));

import CareerStatsPage from "@feat/careerStats/pages/CareerStatsPage";

it("keeps the team someone picks while their own teams are still loading", async () => {
  const router = createMemoryRouter(
    [
      { path: "/stats", element: <CareerStatsPage /> },
      { path: "/stats/:teamId", element: <CareerStatsPage /> },
    ],
    { initialEntries: ["/stats"] },
  );
  render(<RouterProvider router={router} />);
  await waitFor(() => expect(document.querySelector('option[value="z_team"]')).toBeInTheDocument());

  await act(async () => {
    fireEvent.change(screen.getByTestId("career-stats-team-select"), {
      target: { value: "z_team" },
    });
    teams.loading = false;
    teams.tell();
  });

  expect(router.state.location.pathname).toBe("/stats/z_team");
});
