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
  { id: "home", customTeamId: "ct_home", rosterSnapshot: { abbreviation: "HOME" } },
  { id: "away", customTeamId: "ct_away", rosterSnapshot: { abbreviation: "AWAY" } },
];

const Address = () => {
  const { pathname, state } = useLocation();
  return <output>{`${pathname} ${JSON.stringify(state)}`}</output>;
};

const openSchedule = (status: string, userCustomTeamId: string | null = null) => {
  season = { id: "s_1", name: "Spring", status, currentGameDay: 0, userCustomTeamId };
  const game = {
    id: "sg_1",
    gameDay: 0,
    status: "scheduled",
    homeSeasonTeamId: "home",
    awaySeasonTeamId: "away",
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
    [1, "Continue away @ home in Manager Mode", "Watch"],
    [null, "Play away @ home in Manager Mode", "Continue"],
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
    openSchedule("active", "ct_home");
    expect(screen.getByText("3–2, inning 6")).toBeInTheDocument();
    expect(screen.getByTestId("play-game-sg_1")).toHaveAccessibleName(new RegExp(play, "i"));
    expect(screen.getByTestId("watch-game-sg_1")).toHaveTextContent(watch);
    localStorage.clear();
  });

  it.each(["complete", "abandoned"])("offers no games once the season is %s", (status) => {
    openSchedule(status);
    expect(screen.queryByTestId("watch-game-sg_1")).not.toBeInTheDocument();
  });
});
