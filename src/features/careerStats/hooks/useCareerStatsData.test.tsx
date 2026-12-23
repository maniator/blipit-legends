import * as React from "react";

import { render, renderHook, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@storage/db", () => ({
  getDb: vi.fn().mockResolvedValue({
    completedGames: {
      find: vi.fn(() => ({
        // Production code uses only find().$; exec is never called by the reactive path.
        $: {
          subscribe: (fn: (docs: unknown[]) => void) => {
            fn([]);
            return { unsubscribe: vi.fn() };
          },
        },
      })),
    },
  }),
}));

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(() => ({
    teams: [
      { id: "team1", roster: { lineup: [], bench: [], pitchers: [] } },
      { id: "team2", roster: { lineup: [], bench: [], pitchers: [] } },
    ],
    loading: false,
  })),
}));

const mockNavigate = vi.fn();
vi.mock("react-router", async (importOriginal) => {
  const mod = await importOriginal<typeof import("react-router")>();
  return {
    ...mod,
    useNavigate: vi.fn(() => mockNavigate),
  };
});

vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: {
    getTeamCareerBattingStats: vi.fn().mockResolvedValue([]),
    getTeamCareerPitchingStats: vi.fn().mockResolvedValue([]),
    getTeamCareerSummary: vi.fn().mockResolvedValue(null),
    getTeamBattingLeaders: vi
      .fn()
      .mockResolvedValue({ hrLeader: null, avgLeader: null, rbiLeader: null }),
    getTeamPitchingLeaders: vi
      .fn()
      .mockResolvedValue({ eraLeader: null, savesLeader: null, strikeoutsLeader: null }),
  },
}));

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";

import { getDb } from "@storage/db";

import { useCareerStatsData } from "./useCareerStatsData";

function Probe() {
  const { selectedTeamId, dataLoading } = useCareerStatsData();
  return (
    <>
      <div data-testid="selected-team-id">{selectedTeamId}</div>
      <div data-testid="data-loading">{String(dataLoading)}</div>
    </>
  );
}

describe("useCareerStatsData", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
  });
  it("reads selectedTeamId from the :teamId path param", async () => {
    render(
      <MemoryRouter initialEntries={["/stats/team2"]}>
        <Routes>
          <Route path="/stats/:teamId" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("selected-team-id")).toHaveTextContent("team2");
    });
  });

  it("shows the new name of a renamed player, and the last name of one who left", async () => {
    const row = (playerId: string, nameAtGameTime: string) => ({ playerId, nameAtGameTime });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [
        {
          id: "team2",
          roster: { lineup: [{ id: "p1", name: "Ann Stone" }], bench: [], pitchers: [] },
        },
      ],
      loading: false,
    } as unknown as ReturnType<typeof useCustomTeams>);
    vi.mocked(GameHistoryStore.getTeamCareerBattingStats).mockResolvedValueOnce([
      row("p1", "Ann Smith"),
      row("p2", "Bob Jones"),
    ] as never);
    vi.mocked(GameHistoryStore.getTeamBattingLeaders).mockResolvedValueOnce({
      hrLeader: row("p1", "Ann Smith"),
      avgLeader: null,
      rbiLeader: null,
    } as never);
    const { result } = renderHook(() => useCareerStatsData(), {
      wrapper: ({ children }: React.PropsWithChildren) => (
        <MemoryRouter initialEntries={["/stats/team2"]}>
          <Routes>
            <Route path="/stats/:teamId" element={children} />
          </Routes>
        </MemoryRouter>
      ),
    });
    await waitFor(() => expect(result.current.battingRows).toHaveLength(2));
    expect(result.current.battingRows.map((player) => player.nameAtGameTime)).toEqual([
      "Ann Stone",
      "Bob Jones",
    ]);
    expect(result.current.hrLeader?.nameAtGameTime).toBe("Ann Stone");
  });

  it("redirects /stats deterministically when only history team IDs exist", async () => {
    vi.mocked(useCustomTeams).mockReturnValue({ teams: [], loading: false } as any);
    vi.mocked(getDb).mockResolvedValueOnce({
      completedGames: {
        find: vi.fn(() => ({
          // Reactive observable: subscribe fires immediately with the game docs.
          // (exec is not called by the reactive subscription path)
          $: {
            subscribe: (fn: (docs: unknown[]) => void) => {
              fn([{ toJSON: () => ({ homeTeamId: "z_team", awayTeamId: "a_team" }) }]);
              return { unsubscribe: vi.fn() };
            },
          },
        })),
      },
    } as any);

    render(
      <MemoryRouter initialEntries={["/stats"]}>
        <Routes>
          <Route path="/stats" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith("/stats/a_team", { replace: true });
    });
  });

  it("dataLoading is false when no teamId is in the URL", async () => {
    // Guards the fix where the !selectedTeamId branch explicitly calls setDataLoading(false),
    // preventing the loading spinner from being stuck when the user navigates to /stats
    // (no team selected) while a previous team's data load was in flight.
    render(
      <MemoryRouter initialEntries={["/stats"]}>
        <Routes>
          <Route path="/stats" element={<Probe />} />
          <Route path="/stats/:teamId" element={<Probe />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("data-loading")).toHaveTextContent("false");
    });
  });
});
