import * as React from "react";

import type { SeasonGameRecord } from "@feat/league/storage/types";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { gameBreakdownPath } from "@feat/leagues/utils/gameBreakdownPath";
import { seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

import SeasonTeamPage from "./index";

const SEASON = "s_1";
const TEAM = "st_us";

vi.mock("@feat/leagues/hooks/useStoredRecords", () => ({ useStoredRecords: vi.fn() }));
vi.mock("@feat/leagues/context/SeasonContext", () => ({
  SeasonContextProvider: ({ children }: React.PropsWithChildren) => children,
  useSeasonContext: () => ({
    season: { id: "s_1", name: "Tomato Ball", rulesetVersion: 1 },
    seasonTeams: [
      { id: "st_us", rosterSnapshot: { city: "Gumbo", name: "Nibblers", abbreviation: "GUM" } },
      { id: "st_them", rosterSnapshot: { city: "Harbor", name: "Gulls", abbreviation: "HAR" } },
    ],
    loading: false,
  }),
}));

const game = (
  id: string,
  gameDay: number,
  rest: Partial<Record<keyof SeasonGameRecord, unknown>>,
) => ({
  id,
  gameDay,
  status: "completed",
  homeSeasonTeamId: TEAM,
  awaySeasonTeamId: "st_them",
  ...rest,
});

const Elsewhere: React.FunctionComponent = () => {
  const { pathname, state } = useLocation();
  return <output>{`${pathname} ${JSON.stringify(state)}`}</output>;
};

const open = (games: object[]) => {
  vi.mocked(useStoredRecords).mockImplementation((collection) => ({
    records: collection === "seasonGames" ? (games as never[]) : [],
    error: null,
    loading: false,
  }));
  const router = createMemoryRouter(
    [
      { path: "/leagues/:seasonId/teams/:seasonTeamId", element: <SeasonTeamPage /> },
      { path: "*", element: <Elsewhere /> },
    ],
    { initialEntries: [seasonTeamPath(SEASON, TEAM)] },
  );
  render(<RouterProvider router={router} />);
};

/** The text of each game's cells after the day and the opponent. */
const scoresAndResults = () =>
  screen
    .getAllByRole("row")
    .slice(1)
    .map((row) => [...row.children].slice(2).map((cell) => cell.textContent));

describe("SeasonTeamPage", () => {
  afterEach(cleanup);

  it("opens a finished game's box score, which knows the way back", () => {
    open([game("sg_1", 0, { boxscore: { homeScore: 3, awayScore: 1 } })]);
    fireEvent.click(
      screen.getByRole("link", { name: "Day 1, Harbor Gulls, 3–1. Open the box score" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      `${gameBreakdownPath(SEASON, "sg_1")} {"fromTeam":"Gumbo Nibblers"}`,
    );
  });

  it("puts the team's own score first, at home and away", () => {
    const away = { homeSeasonTeamId: "st_them", awaySeasonTeamId: TEAM };
    open([
      game("sg_1", 0, { boxscore: { homeScore: 3, awayScore: 1 } }),
      game("sg_2", 1, { boxscore: { homeScore: 3, awayScore: 1 }, ...away }),
    ]);
    expect(scoresAndResults()).toEqual([
      ["3–1", "W"],
      ["1–3", "L"],
    ]);
  });

  it("has nothing to open for a game without a saved score", () => {
    open([game("sg_1", 0, { boxscore: null })]);
    expect(screen.getByRole("cell", { name: /Harbor Gulls/ })).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
