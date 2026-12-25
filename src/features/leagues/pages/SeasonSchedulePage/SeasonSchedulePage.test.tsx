import * as React from "react";

import { scheduledTimeOfDay } from "@blipit/league";
import { simulateGame } from "@feat/league/storage/leagueStore";
import { writeSeasonGameProgress } from "@feat/leagues/storage/seasonGameProgress";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { useLiveRxQuery } from "rxdb/plugins/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import SeasonSchedulePage from "./index";

vi.mock("rxdb/plugins/react", () => ({ useLiveRxQuery: vi.fn() }));
vi.mock("@feat/league/storage/leagueStore", () => ({ simulateGame: vi.fn() }));
vi.mock("@feat/teamLogos/hooks/useSavedTeams", () => ({ useSavedTeams: () => new Map() }));
vi.mock("@feat/teamLogos/components/TeamLogo", () => ({
  default: ({ team }: { team?: { name: string } }) => <i>{`[${team?.name}]`}</i>,
}));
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

const keepGame = (managedTeam: 0 | 1 | null) =>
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

const openSchedule = (
  status: string,
  { userCustomTeamId = null, currentGameDay = 0, ...gameOverrides }: Record<string, unknown> = {},
) => {
  season = { id: "s_1", name: "Spring", status, currentGameDay, userCustomTeamId };
  const game = {
    id: "sg_1",
    gameDay: 0,
    status: "scheduled",
    homeSeasonTeamId: "home",
    awaySeasonTeamId: "away",
    derivedSeed: "1",
    ...gameOverrides,
  };
  vi.mocked(useLiveRxQuery).mockReturnValue({
    results: [{ toJSON: () => game }],
    loading: false,
  } as unknown as ReturnType<typeof useLiveRxQuery>);
  const page = () => (
    <MemoryRouter>
      <SeasonSchedulePage />
      <Address />
    </MemoryRouter>
  );
  const { rerender } = render(page());
  expect(screen.getByTestId("game-row-sg_1")).toBeInTheDocument();
  /** What the database does once the game has a result. */
  return (result: Record<string, unknown>) => {
    vi.mocked(useLiveRxQuery).mockReturnValue({
      results: [{ toJSON: () => ({ ...game, ...result }) }],
      loading: false,
    } as unknown as ReturnType<typeof useLiveRxQuery>);
    rerender(page());
  };
};

describe("SeasonSchedulePage", () => {
  it("offers today's games of an active season", () => {
    openSchedule("active");
    expect(screen.getByTestId("watch-game-sg_1")).toBeEnabled();
  });

  it("goes to the current day, which can be far down a long season", () => {
    openSchedule("active", { currentGameDay: 30, gameDay: 30 });
    const today = screen.getByRole("heading", { name: "Day 31" });
    // On the heading itself: other test files leave their own version on the prototype.
    today.scrollIntoView = vi.fn();
    fireEvent.click(screen.getByRole("link", { name: "Go to day 31" }));
    expect(today.scrollIntoView).toHaveBeenCalledOnce();
    expect(today).toHaveFocus();
  });

  it.each([
    ["on the first day", "active", 0],
    ["once the season is over", "complete", 13],
  ])("has no link to the current day %s", (_, status, currentGameDay) => {
    openSchedule(status, { currentGameDay });
    expect(screen.queryByRole("link", { name: /Go to day/ })).not.toBeInTheDocument();
  });

  it("says when each game is played, before and after it", () => {
    const time = { day: "Day", sunset: "Sunset", night: "Night" }[scheduledTimeOfDay("1")];
    const finish = openSchedule("active");
    expect(screen.getByTestId("game-row-sg_1")).toHaveTextContent(time);
    finish({ status: "completed", boxscore: { awayScore: 2, homeScore: 5 } });
    expect(screen.getByTestId("game-row-sg_1")).toHaveTextContent(time);
    expect(
      screen.getByRole("link", { name: new RegExp(`5, ${time} game`, "i") }),
    ).toBeInTheDocument();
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
    keepGame(managedTeam);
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

  it("has the logo, the short and the full name of each team", () => {
    openSchedule("active");
    const row = screen.getByTestId("game-row-sg_1");
    expect(row).toHaveTextContent("[Foxes]FOXFoxes@[Owls]OWLBoise Owls");
  });

  it("opens the box score of a finished game", () => {
    openSchedule("complete", { status: "completed", boxscore: { awayScore: 2, homeScore: 5 } });
    const row = screen.getByRole("link", {
      name: "Foxes 2, Boise Owls 5, night game. Open the box score",
    });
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

describe("SeasonSchedulePage, simulating one game", () => {
  const confirm = vi.fn();
  const simulateButton = () => screen.getByTestId("simulate-game-sg_1");
  const pressSimulate = () => act(async () => fireEvent.click(simulateButton()));

  beforeEach(() => {
    vi.stubGlobal("confirm", confirm.mockReset());
    vi.mocked(simulateGame)
      .mockReset()
      .mockResolvedValue({ status: "completed", awayScore: 2, homeScore: 5 });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it.each([null, "ct_home"])("is offered for each of today's games (managing %s)", (managed) => {
    openSchedule("active", { userCustomTeamId: managed });
    expect(simulateButton()).toHaveAccessibleName("Simulate Foxes @ Boise Owls");
  });

  it("is not offered for a later day", () => {
    openSchedule("active", { gameDay: 1 });
    expect(screen.queryByTestId("simulate-game-sg_1")).not.toBeInTheDocument();
  });

  it("plays that game once, and holds the other buttons meanwhile", async () => {
    let finish = () => {};
    vi.mocked(simulateGame).mockReturnValue(
      new Promise((resolve) => {
        finish = () => resolve({ status: "completed", awayScore: 2, homeScore: 5 });
      }),
    );
    const store = openSchedule("active");
    fireEvent.click(simulateButton());
    fireEvent.click(simulateButton());
    expect(simulateButton()).toHaveTextContent("Simulating…");
    expect(screen.getByTestId("watch-game-sg_1")).toBeDisabled();
    await act(async () => finish());
    expect(simulateGame).toHaveBeenCalledExactlyOnceWith("s_1", "sg_1");

    store({ status: "completed", boxscore: { awayScore: 2, homeScore: 5 } });
    expect(screen.getByRole("link", { name: /Foxes 2, Boise Owls 5/ })).toHaveFocus();
  });

  it("asks before a game that was left is played again", async () => {
    keepGame(null);
    openSchedule("active");
    confirm.mockReturnValue(false);
    await pressSimulate();
    expect(confirm).toHaveBeenCalledOnce();
    expect(simulateGame).not.toHaveBeenCalled();
    expect(screen.getByTestId("watch-game-sg_1")).toHaveTextContent("Continue");

    confirm.mockReturnValue(true);
    await pressSimulate();
    expect(simulateGame).toHaveBeenCalledOnce();
  });

  it("says why a game could not be simulated, and lets the player try again", async () => {
    openSchedule("active");
    vi.mocked(simulateGame).mockRejectedValueOnce(new Error("Played in another tab."));
    await pressSimulate();
    expect(screen.getByRole("alert")).toHaveTextContent("Played in another tab.");
    expect(simulateButton()).toBeEnabled();

    vi.mocked(simulateGame).mockResolvedValueOnce({ status: "season_over" });
    await pressSimulate();
    expect(screen.getByRole("alert")).toHaveTextContent("This season was abandoned.");

    await pressSimulate();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
