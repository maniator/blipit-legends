import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";
import { describe, expect, it, vi } from "vitest";

import SeasonSchedulePage from "./index";

vi.mock("rxdb/plugins/react", () => ({ useLiveRxQuery: vi.fn() }));
vi.mock("@feat/leagues/context/SeasonContext", () => ({
  SeasonContextProvider: ({ children }: React.PropsWithChildren) => children,
  useSeasonContext: () => ({ season, seasonTeams: [], loading: false, error: null }),
}));

let season = {};

const Address = () => {
  const { pathname, state } = useLocation();
  return <output>{`${pathname} ${JSON.stringify(state)}`}</output>;
};

const openSchedule = (status: string) => {
  season = { id: "s_1", name: "Spring", status, currentGameDay: 0, userCustomTeamId: null };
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

  it.each(["complete", "abandoned"])("offers no games once the season is %s", (status) => {
    openSchedule(status);
    expect(screen.queryByTestId("watch-game-sg_1")).not.toBeInTheDocument();
  });
});
