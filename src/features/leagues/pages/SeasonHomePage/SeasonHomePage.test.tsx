import * as React from "react";

import {
  advanceSeason,
  manageTeam,
  playAhead,
  simulateGame,
  simulateNextDay,
} from "@feat/league/storage/leagueStore";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SeasonHomePage from "./index";

vi.mock("rxdb/plugins/react", () => ({ useLiveRxQuery: () => ({ results: [], loading: false }) }));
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
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ keptLeagueGame: vi.fn() }));
// These read the database themselves. LeaguesHubPage.test.tsx shows them on this page for real.
vi.mock("@feat/leagues/components/SeasonRecap", () => ({ default: () => <p>Recap</p> }));
vi.mock("@feat/leagues/components/LeagueChampions", () => ({ default: () => null }));
vi.mock("@feat/leagues/utils/leftGames", () => ({ mayReplayLeftGames: vi.fn() }));

const seasonTeams = [{ id: "mine", customTeamId: "ct_mine", rosterSnapshot: { name: "Mine" } }];
let season: Record<string, unknown> = {};

const openSeason = (userCustomTeamId: string | null, status = "active") => {
  season = { id: "s_1", name: "Spring", status, currentGameDay: 0, userCustomTeamId };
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

  describe("the managed team", () => {
    const pick = async (value: string) => {
      fireEvent.change(screen.getByTestId("pick-team-select"), { target: { value } });
      await click("pick-team-button");
    };

    it("is named", () => {
      openSeason("ct_mine");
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
      openSeason(null, "complete");
      expect(screen.getByText("Recap")).toBeVisible();
      expect(screen.queryByTestId("pick-team-form")).toBeNull();
    });
  });
});
