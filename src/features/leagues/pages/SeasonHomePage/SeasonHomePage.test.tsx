import * as React from "react";

import { drawDivisions, HEAD_TO_HEAD_RULESET } from "@blipit/league";
import {
  advanceSeason,
  manageTeam,
  playAhead,
  simulateGame,
  simulateNextDay,
} from "@feat/league/storage/leagueStore";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SeasonHomePage from "./index";

vi.mock("rxdb/plugins/react", () => ({
  useLiveRxQuery: () => ({
    results: games.map((game) => ({ toJSON: () => game })),
    loading: false,
  }),
}));
vi.mock("@feat/leagues/context/SeasonContext", () => ({
  SeasonContextProvider: ({ children }: React.PropsWithChildren) => children,
  useSeasonContext: () => ({ season, seasonTeams, loading: false, error: null }),
}));
vi.mock("@feat/league/storage/leagueStore", () => ({
  advanceSeason: vi.fn(),
  manageTeam: vi.fn(),
  renameSeason: vi.fn(),
  playAhead: vi.fn(),
  simulateGame: vi.fn(),
  simulateNextDay: vi.fn(),
}));
vi.mock("@feat/leagues/hooks/useFinalSeries", () => ({ useFinalSeries: () => null }));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ keptLeagueGame: vi.fn() }));
vi.mock("@feat/leagues/utils/leftGames", () => ({ mayReplayLeftGames: vi.fn() }));

const makeTeam = (id: string, name: string) => ({
  id,
  customTeamId: `ct_${id}`,
  rosterSnapshot: { name },
});
let seasonTeams = [makeTeam("mine", "Mine")];
let games: Record<string, unknown>[] = [];
let season: Record<string, unknown> = {};

const openSeason = (
  userCustomTeamId: string | null,
  rulesetVersion = 1,
  overrides: Record<string, unknown> = {},
) => {
  season = {
    id: "s_1",
    name: "Spring",
    status: "active",
    currentGameDay: 0,
    userCustomTeamId,
    rulesetVersion,
    ...overrides,
  };
  return render(
    <MemoryRouter initialEntries={["/leagues/s_1"]}>
      <Routes>
        <Route path="/leagues/:seasonId" element={<SeasonHomePage />} />
      </Routes>
    </MemoryRouter>,
  );
};
const click = (testId: string) => act(async () => fireEvent.click(screen.getByTestId(testId)));

describe("SeasonHomePage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seasonTeams = [makeTeam("mine", "Mine")];
    games = [];
    vi.mocked(mayReplayLeftGames).mockResolvedValue(true);
    vi.mocked(keptLeagueGame).mockReturnValue(null);
    vi.mocked(advanceSeason).mockResolvedValue({ nextGameId: "sg_1" } as never);
    vi.mocked(simulateGame).mockResolvedValue({ status: "completed" } as never);
  });

  it("simulates a single day, however often the button is pressed", async () => {
    openSeason(null);
    const button = screen.getByTestId("simulate-day-button");
    fireEvent.click(button);
    fireEvent.click(button);
    await act(async () => {});
    expect(simulateNextDay).toHaveBeenCalledOnce();
  });

  it("simulates nothing when the player would rather finish a game", async () => {
    vi.mocked(mayReplayLeftGames).mockResolvedValue(false);
    openSeason(null);
    await click("simulate-day-button");
    expect(simulateNextDay).not.toHaveBeenCalled();
    expect(screen.getByTestId("simulate-day-button")).toBeEnabled();
  });

  it("offers the player's next game, and asks before simulating it", async () => {
    openSeason("ct_mine");
    await click("simulate-day-button");
    expect(screen.getByTestId("next-game-ready-msg")).toHaveTextContent("Your next game is ready!");
    expect(screen.getByTestId("play-next-game-button")).toHaveTextContent("Play");

    vi.mocked(mayReplayLeftGames).mockResolvedValue(false);
    await click("auto-sim-next-game-button");
    expect(mayReplayLeftGames).toHaveBeenLastCalledWith({
      seasonId: "s_1",
      userSeasonTeamId: "mine",
      ownGameId: "sg_1",
    });
    expect(simulateGame).not.toHaveBeenCalled();
    expect(screen.getByTestId("auto-sim-next-game-button")).toBeEnabled();

    vi.mocked(mayReplayLeftGames).mockResolvedValue(true);
    await click("auto-sim-next-game-button");
    expect(simulateGame).toHaveBeenCalledWith("s_1", "sg_1");
  });

  it.each([
    ["manage", "play-next-game-button"],
    ["watch", "watch-next-game-button"],
  ] as const)("continues a next game that was left (%s)", async (choice, button) => {
    vi.mocked(keptLeagueGame).mockReturnValue({ inning: 5, score: [2, 1], choice });
    openSeason("ct_mine");
    await click("simulate-day-button");
    expect(screen.getByTestId("next-game-ready-msg")).toHaveTextContent("waits in inning 5");
    expect(screen.getByTestId(button)).toHaveTextContent("Continue");
    expect(screen.getAllByText(/Continue/)).toHaveLength(1);
  });

  it("keeps the next game on offer when the player would rather finish it than play ahead", async () => {
    vi.stubGlobal("confirm", () => true);
    openSeason("ct_mine");
    await click("simulate-day-button");
    vi.mocked(mayReplayLeftGames).mockResolvedValue(false);
    await click("play-to-end-button");
    expect(playAhead).not.toHaveBeenCalled();
    expect(screen.getByTestId("play-next-game-button")).toBeEnabled();

    vi.mocked(mayReplayLeftGames).mockResolvedValue(true);
    vi.mocked(playAhead).mockResolvedValue({ gamesSimulated: 4 });
    await click("play-to-end-button");
    expect(screen.queryByTestId("play-next-game-button")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  describe("teams with the same record", () => {
    const makeGame = (home: string, homeScore: number, awayScore: number, away: string) => ({
      id: `${home}-${away}`,
      status: "completed",
      homeSeasonTeamId: home,
      awaySeasonTeamId: away,
      boxscore: { homeScore, awayScore },
    });
    const teamOrder = () =>
      screen.getAllByTitle("View team").map((row) => row.querySelector("td")!.textContent);

    // The Owls beat the Foxes, who have by far the better runs.
    beforeEach(() => {
      seasonTeams = [
        makeTeam("f", "Foxes"),
        makeTeam("o", "Owls"),
        makeTeam("c", "Crows"),
        makeTeam("x", "Larks"),
      ];
      games = [makeGame("o", 2, 1, "f"), makeGame("f", 20, 0, "c"), makeGame("x", 1, 0, "o")];
    });

    it("are ordered by their games against each other, and the page says how", () => {
      openSeason(null, HEAD_TO_HEAD_RULESET);
      expect(teamOrder()).toEqual(["Larks", "Owls", "Foxes", "Crows"]);
      expect(screen.getByText(/ordered by their games against each other/)).toBeInTheDocument();
    });

    it("name what settled the title once the season is over", () => {
      games = [makeGame("f", 2, 1, "o"), makeGame("o", 2, 1, "f")];
      openSeason(null, HEAD_TO_HEAD_RULESET, { status: "complete", championTeamId: "f" });
      expect(screen.getByText(/Foxes won the title on a coin flip\./)).toBeInTheDocument();
    });

    it("keep the order by runs in an older season", () => {
      openSeason(null, HEAD_TO_HEAD_RULESET - 1);
      expect(teamOrder()).toEqual(["Larks", "Foxes", "Owls", "Crows"]);
      expect(
        screen.queryByText(/ordered by their games against each other/),
      ).not.toBeInTheDocument();
    });
  });

  it("has one table for a season without divisions", () => {
    openSeason(null);
    expect(screen.getAllByRole("table")).toEqual([
      screen.getByRole("table", { name: "Standings" }),
    ]);
    expect(screen.queryByText(/Division|League$/)).toBeNull();
  });

  it("shows a table for each division under the name of its league", () => {
    const ids = Array.from({ length: 16 }, (_, i) => `ct_${i}`);
    seasonTeams = ids.map((id) => ({ id, customTeamId: id, rosterSnapshot: { name: `T${id}` } }));
    const { leagues, divisions } = drawDivisions(ids, { masterSeed: "s", dhEnabled: true });
    openSeason(null, 1, { leagues, featureFlags: { divisions } });

    expect(screen.getByRole("heading", { name: "East League" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "West League" })).toBeVisible();
    const table = screen.getByRole("table", { name: "West League, North Division standings" });
    const names = within(table)
      .getAllByTitle("View team")
      .map((row) => row.firstElementChild!.textContent);
    expect(names.sort()).toEqual(divisions[2].teamIds.map((id) => `T${id}`).sort());
    expect(screen.getAllByRole("table")).toHaveLength(4);

    const button = screen.getByTestId("simulate-day-button");
    const isBeforeTables = button.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(isBeforeTables).toBeTruthy();
  });

  it("explains a tie for the title between teams of two divisions", () => {
    const ids = Array.from({ length: 16 }, (_, i) => `ct_${i}`);
    seasonTeams = ids.map((id) => ({ id, customTeamId: id, rosterSnapshot: { name: `T${id}` } }));
    const { leagues, divisions } = drawDivisions(ids, { masterSeed: "s", dhEnabled: true });
    games = divisions.map(({ teamIds: [home, away] }, i) => ({
      id: `g${i}`,
      status: "completed",
      homeSeasonTeamId: home,
      awaySeasonTeamId: away,
      boxscore: { homeScore: 9 - i, awayScore: 1 },
    }));
    const [champion] = divisions[0].teamIds;
    openSeason(null, HEAD_TO_HEAD_RULESET, {
      status: "complete",
      championTeamId: champion,
      leagues,
      featureFlags: { divisions },
    });
    expect(
      screen.getByText(new RegExp(`T${champion} won the title on run differential\\.`)),
    ).toBeVisible();
  });

  describe("the managed team", () => {
    const pick = async (value: string) => {
      fireEvent.change(screen.getByTestId("pick-team-select"), { target: { value } });
      await click("pick-team-button");
    };

    it("is named, and marked in the standings", () => {
      openSeason("ct_mine");
      expect(screen.getByTitle("View team")).toHaveTextContent("Mine Your team");
      expect(screen.getByTestId("managed-team")).toHaveTextContent("Your team: Mine");
      expect(screen.queryByTestId("pick-team-form")).toBeNull();
    });

    it("can be picked in a season that was only watched", async () => {
      openSeason(null);
      expect(screen.getByTestId("simulate-day-button")).toHaveTextContent("Simulate Next Day");
      expect(screen.getByTestId("pick-team-button")).toBeDisabled();
      await pick("mine");
      expect(manageTeam).toHaveBeenCalledExactlyOnceWith("s_1", "mine");
    });

    it("can't be picked while games are simulated", async () => {
      let finish = () => {};
      vi.mocked(simulateNextDay).mockReturnValueOnce(
        new Promise((resolve) => {
          finish = () => resolve({ gamesSimulated: 4, seasonComplete: false });
        }),
      );
      openSeason(null);
      fireEvent.change(screen.getByTestId("pick-team-select"), { target: { value: "mine" } });
      await click("simulate-day-button");
      expect(screen.getByTestId("pick-team-select")).toBeDisabled();
      expect(screen.getByTestId("pick-team-button")).toBeDisabled();
      await act(async () => finish());
      expect(screen.getByTestId("pick-team-button")).toBeEnabled();
    });

    it("can't be picked while games are played ahead", async () => {
      vi.stubGlobal("confirm", () => true);
      let finish = () => {};
      vi.mocked(playAhead).mockReturnValueOnce(
        new Promise((resolve) => {
          finish = () => resolve({ gamesSimulated: 4 });
        }),
      );
      openSeason(null);
      fireEvent.change(screen.getByTestId("pick-team-select"), { target: { value: "mine" } });
      await click("play-to-end-button");
      expect(screen.getByTestId("pick-team-button")).toBeDisabled();
      await act(async () => finish());
      expect(screen.getByTestId("pick-team-button")).toBeEnabled();
      vi.unstubAllGlobals();
    });

    it("says why it could not be picked, and can be tried again", async () => {
      vi.mocked(manageTeam).mockRejectedValueOnce(new Error("Reload the page"));
      openSeason(null);
      await pick("mine");
      expect(screen.getByRole("alert")).toHaveTextContent("Reload the page");
      await click("pick-team-button");
      expect(screen.queryByRole("alert")).toBeNull();
    });

    it("is not offered once the season is over", () => {
      openSeason(null, 1, { status: "complete" });
      expect(screen.queryByTestId("pick-team-form")).toBeNull();
    });
  });
});
