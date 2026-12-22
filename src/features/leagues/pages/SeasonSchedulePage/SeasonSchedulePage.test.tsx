import * as React from "react";

import { writeSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";
import { describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import SeasonSchedulePage from "./index";

vi.mock("rxdb/plugins/react", () => ({ useLiveRxQuery: vi.fn() }));
vi.mock("@feat/leagues/context/SeasonContext", () => ({
  SeasonContextProvider: ({ children }: React.PropsWithChildren) => children,
  useSeasonContext: () => ({ season, seasonTeams, loading: false, error: null }),
}));

let season = {};
const seasonTeams = [
  {
    id: "home",
    customTeamId: "ct_home",
    rosterSnapshot: { name: "Owls", city: "Boise", abbreviation: "OWL" },
  },
  { id: "away", customTeamId: "ct_away", rosterSnapshot: { name: "Foxes" } },
];

const Address = () => {
  const { pathname, state } = useLocation();
  return <output>{`${pathname} ${JSON.stringify(state)}`}</output>;
};

const openSchedule = (
  status: string,
  { userCustomTeamId = null, ...gameOverrides }: Record<string, unknown> = {},
) => {
  season = { id: "s_1", name: "Spring", status, currentGameDay: 0, userCustomTeamId };
  const game = {
    id: "sg_1",
    gameDay: 0,
    status: "scheduled",
    homeSeasonTeamId: "home",
    awaySeasonTeamId: "away",
    ...gameOverrides,
  };
  vi.mocked(useLiveRxQuery).mockReturnValue({
    results: [{ toJSON: () => game }],
    loading: false,
  } as unknown as ReturnType<typeof useLiveRxQuery>);
  render(
    <MemoryRouter>
      <SeasonSchedulePage />
      <Address />
    </MemoryRouter>,
  );
  expect(screen.getByTestId("game-row-sg_1")).toBeInTheDocument();
};

describe("SeasonSchedulePage", () => {
  it("offers today's games of an active season", () => {
    openSchedule("active");
    expect(screen.getByTestId("watch-game-sg_1")).toBeEnabled();
  });

  it("opens a game at its own address", () => {
    openSchedule("active");
    fireEvent.click(screen.getByTestId("watch-game-sg_1"));
    expect(screen.getByText('/game/league/sg_1 {"choice":"watch"}')).toBeInTheDocument();
  });

  it.each([
    [1, "Continue Foxes @ Boise Owls in Manager Mode", "Watch"],
    [null, "Play Foxes @ Boise Owls in Manager Mode", "Continue"],
  ] as const)("says where a game was left (managed team %s)", (managedTeam, play, watch) => {
    writeSeasonGameProgress({
      seed: "s",
      setup: {
        strategy: "balanced",
        managedTeam,
        managerMode: managedTeam !== null,
        homeTeam: "ct_home",
        awayTeam: "ct_away",
        seasonGameId: "sg_1",
      },
      stateSnapshot: { state: makeState({ inning: 6, score: [3, 2] }), rngState: 1 },
    });
    openSchedule("active", { userCustomTeamId: "ct_home" });
    expect(screen.getByText("3–2, inning 6")).toBeInTheDocument();
    expect(screen.getByTestId("play-game-sg_1")).toHaveAccessibleName(new RegExp(play, "i"));
    expect(screen.getByTestId("watch-game-sg_1")).toHaveTextContent(watch);
    localStorage.clear();
  });

  it.each(["complete", "abandoned"])("offers no games once the season is %s", (status) => {
    openSchedule(status);
    expect(screen.queryByTestId("watch-game-sg_1")).not.toBeInTheDocument();
  });

  it("has both the full and the short name of each team", () => {
    openSchedule("active");
    const row = screen.getByTestId("game-row-sg_1");
    expect(row).toHaveTextContent("FOXFoxes@OWLBoise Owls");
  });

  it("opens the box score of a finished game", () => {
    openSchedule("complete", { status: "completed", boxscore: { awayScore: 2, homeScore: 5 } });
    const row = screen.getByRole("link", { name: "Foxes 2, Boise Owls 5. Open the box score" });
    expect(row).toHaveTextContent("2–5");
    fireEvent.click(row);
    expect(
      screen.getByText('/leagues/s_1/games/sg_1 {"openedFrom":"Schedule"}'),
    ).toBeInTheDocument();
  });

  it("ignores the second tap of a double tap", () => {
    openSchedule("complete", { status: "completed", boxscore: { awayScore: 2, homeScore: 5 } });
    fireEvent.click(screen.getByRole("link", { name: /Open the box score/ }), { detail: 2 });
    expect(screen.getByText("/ null")).toBeInTheDocument();
  });
});
