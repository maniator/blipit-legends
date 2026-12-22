import * as React from "react";

import { drawDivisions } from "@blipit/league";
import {
  advanceSeason,
  manageTeam,
  simulateGame,
  simulateNextDay,
} from "@feat/league/storage/leagueStore";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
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
  simulateGame: vi.fn(),
  simulateNextDay: vi.fn(),
}));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ keptLeagueGame: vi.fn() }));
vi.mock("@feat/leagues/utils/leftGames", () => ({ mayReplayLeftGames: vi.fn() }));

const MINE = { id: "mine", customTeamId: "ct_mine", rosterSnapshot: { name: "Mine" } };
let seasonTeams = [MINE];
let season: Record<string, unknown> = {};

const openSeason = (userCustomTeamId: string | null, status = "active", more = {}) => {
  season = { id: "s_1", name: "Spring", status, currentGameDay: 0, userCustomTeamId, ...more };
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
    seasonTeams = [MINE];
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
    openSeason(null, "active", { leagues, featureFlags: { divisions } });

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

  describe("the managed team", () => {
    const pick = async (value: string) => {
      fireEvent.change(screen.getByTestId("pick-team-select"), { target: { value } });
      await click("pick-team-button");
    };

    it("is named, and marked in the standings", () => {
      openSeason("ct_mine");
      expect(screen.getByTitle("View team")).toHaveTextContent("Mine (you)");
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
      expect(screen.queryByTestId("pick-team-form")).toBeNull();
    });
  });
});
