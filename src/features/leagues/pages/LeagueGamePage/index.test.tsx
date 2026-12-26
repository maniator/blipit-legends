import * as React from "react";

import { useGamePlace } from "@feat/gameplay/context/gamePlace";
import { continueLeagueGame, keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { countFinishedLeagueGames } from "@feat/leagues/utils/finishNewEngineGame";
import {
  loadLeagueGame,
  loadStarterChoices,
  setUpLeagueGame,
} from "@feat/leagues/utils/leagueGame";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ExhibitionGameSetup, SaveRecord } from "@storage/types";

import LeagueGamePage from "./index";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({
  continueLeagueGame: vi.fn(),
  keptLeagueGame: vi.fn(),
}));
vi.mock("@feat/leagues/storage/seasonGameProgress", () => ({ noteKeptEngineGames: vi.fn() }));
vi.mock("@feat/leagues/utils/finishNewEngineGame", () => ({ countFinishedLeagueGames: vi.fn() }));
vi.mock("@feat/leagues/utils/leagueGame", () => ({
  loadLeagueGame: vi.fn(),
  loadStarterChoices: vi.fn(),
  setUpLeagueGame: vi.fn(),
}));

const save = { id: "save_1" } as SaveRecord;

vi.mock("@feat/gameplay/components/Game", () => ({
  default: function GameMock(props: {
    pendingGameSetup: ExhibitionGameSetup | null;
    onConsumeGameSetup: () => void;
    onBackToHome: () => void;
    onNewGame: () => void;
  }) {
    const { openSave } = useGamePlace();
    const [firstSetup] = React.useState(props.pendingGameSetup);
    return (
      <div data-testid="game" data-seed={firstSetup?.seed ?? "continued"}>
        <button onClick={props.onConsumeGameSetup}>started</button>
        <button onClick={props.onBackToHome}>back</button>
        <button onClick={props.onNewGame}>after the game</button>
        <button onClick={() => openSave?.(save, () => {})}>load a save</button>
      </div>
    );
  },
}));

const openGame = {
  day: 3,
  seasonId: "s_1",
  awayName: "Owls",
  homeName: "Foxes",
  playoff: null,
  status: "open",
} as const;

const openPage = (state: unknown = null, id = "sg_1", key = `key ${id}`, search = "") => {
  const ctx = { onGameSessionStarted: vi.fn(), onGameOver: vi.fn() };
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={ctx} />,
        children: [
          { path: "/game/league/:seasonGameId", element: <LeagueGamePage /> },
          { path: "*", element: <div data-testid="elsewhere" /> },
        ],
      },
    ],
    { initialEntries: [{ pathname: `/game/league/${id}`, search, state, key }] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  vi.mocked(loadLeagueGame).mockResolvedValue({ ...openGame, playersSide: 1 });
  vi.mocked(setUpLeagueGame).mockImplementation(async (_db, id) => {
    return { seed: `seed of ${id}` } as ExhibitionGameSetup;
  });
  vi.mocked(continueLeagueGame).mockReturnValue(false);
  vi.mocked(keptLeagueGame).mockReturnValue(null);
});

describe("LeagueGamePage", () => {
  it.each([
    ["manage", 1],
    ["watch", null],
  ])("starts the game when the player chose to %s", async (choice, managedTeam) => {
    const router = openPage({ choice });
    expect(await screen.findByTestId("game")).toHaveAttribute("data-seed", "seed of sg_1");
    expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", {
      managedTeam,
      starterId: null,
    });

    // A reload keeps the history entry, and must not start the game a second time.
    fireEvent.click(screen.getByText("started"));
    const { key } = router.state.location;
    cleanup();
    vi.mocked(continueLeagueGame).mockReturnValue(true);
    openPage({ choice }, "sg_1", key);
    expect(await screen.findByTestId("game")).toHaveAttribute("data-seed", "continued");
    expect(setUpLeagueGame).toHaveBeenCalledTimes(1);
  });

  it("takes no time of day from its address or from the page before", async () => {
    openPage({ choice: "watch", timeOfDay: "day" }, "sg_1", "key", "?timeOfDay=day&time=day");
    await screen.findByTestId("game");
    expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", {
      managedTeam: null,
      starterId: null,
    });
  });

  it("does not navigate when the game starts, which would cancel a Back", async () => {
    const router = openPage({ choice: "watch" });
    await screen.findByTestId("game");
    const navigated = vi.fn();
    router.subscribe(navigated);
    fireEvent.click(screen.getByText("started"));
    expect(navigated).not.toHaveBeenCalled();
  });

  it("continues the game that was left when it is opened by its address", async () => {
    vi.mocked(continueLeagueGame).mockReturnValue(true);
    openPage();
    expect(await screen.findByTestId("game")).toHaveAttribute("data-seed", "continued");
    expect(continueLeagueGame).toHaveBeenCalledWith("sg_1", 1);
    expect(setUpLeagueGame).not.toHaveBeenCalled();
  });

  it("asks before it starts a game that is opened by its address", async () => {
    openPage();
    const title = await screen.findByRole("heading", { name: "Owls @ Foxes" });
    // The focus moves just after the title appears.
    await waitFor(() => expect(title).toHaveFocus());
    expect(screen.queryByTestId("game")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Manager Mode/ }));
    await screen.findByTestId("game");
    expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", {
      managedTeam: 1,
      starterId: null,
    });
  });

  it("offers only watching when the player's team is not in the game", async () => {
    vi.mocked(loadLeagueGame).mockResolvedValue({ ...openGame, playersSide: null });
    openPage();
    expect(await screen.findByRole("button", { name: /Watch/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Manager Mode/ })).not.toBeInTheDocument();
  });

  it.each([
    [{ ...openGame, status: "finished", awayScore: 3, homeScore: 5 }, "Owls 3, Foxes 5"],
    [{ ...openGame, status: "season_over" }, "Owls @ Foxes"],
    [{ ...openGame, status: "not_yet", day: 4 }, "Owls @ Foxes"],
  ] as const)("never plays a game that is not open (%o)", async (game, title) => {
    vi.mocked(loadLeagueGame).mockResolvedValue(game);
    vi.mocked(continueLeagueGame).mockReturnValue(true);
    const router = openPage({ choice: "manage" });
    expect(await screen.findByRole("heading", { name: title })).toBeInTheDocument();
    expect(setUpLeagueGame).not.toHaveBeenCalled();
    expect(continueLeagueGame).not.toHaveBeenCalled();
    expect(countFinishedLeagueGames).toHaveBeenCalledWith(expect.anything(), "sg_1");
    expect(countFinishedLeagueGames).toHaveBeenCalledBefore(vi.mocked(loadLeagueGame));
    fireEvent.click(screen.getByRole("button", { name: "Go to the schedule" }));
    expect(router.state.location.search).toBe(`?day=${game.day}`);
    expect(router.state.location.pathname).toBe("/leagues/s_1/schedule");
  });

  it("says so when the game is not on this device", async () => {
    vi.mocked(loadLeagueGame).mockResolvedValue({ status: "unknown" });
    const router = openPage();
    await screen.findByRole("heading", { name: "Game not found" });
    fireEvent.click(screen.getByRole("button", { name: "Go to Leagues" }));
    expect(router.state.location.pathname).toBe("/leagues");
  });

  it("explains itself when the game can't be set up", async () => {
    vi.mocked(setUpLeagueGame).mockRejectedValue(new Error("no roster"));
    const router = openPage({ choice: "watch" });
    await screen.findByRole("heading", { name: "This game can't be opened" });
    fireEvent.click(screen.getByRole("button", { name: "Go to the schedule" }));
    expect(router.state.location.pathname).toBe("/leagues/s_1/schedule");
  });

  it.each(["back", "after the game"])("goes to the schedule: %s", async (button) => {
    const router = openPage({ choice: "watch" });
    fireEvent.click(await screen.findByText(button));
    expect(router.state.location.search).toBe("?day=3");
    expect(router.state.location.pathname).toBe("/leagues/s_1/schedule");
  });

  it("opens a loaded save on the page for saves", async () => {
    const router = openPage({ choice: "watch" });
    fireEvent.click(await screen.findByText("load a save"));
    expect(router.state.location).toMatchObject({
      pathname: "/game",
      state: { pendingLoadSave: save, pendingGameSetup: null },
    });
  });

  it("starts over for another league game", async () => {
    const router = openPage({ choice: "watch" });
    await screen.findByTestId("game");
    await router.navigate("/game/league/sg_2", { state: { choice: "watch" } });
    await waitFor(() =>
      expect(screen.getByTestId("game")).toHaveAttribute("data-seed", "seed of sg_2"),
    );
  });

  it("a semifinal leads back to the playoffs", async () => {
    vi.mocked(loadLeagueGame).mockResolvedValue({
      ...openGame,
      playoff: {
        round: "semi1",
        name: "Semifinal, game 2",
        number: 2,
        bestOf: 3,
        story: "Tied 1–1.",
      },
      playersSide: null,
    });
    openPage(null, "s_1:semi1:2");
    expect(await screen.findByText("Semifinal, game 2. Tied 1–1.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "← The playoffs" })).toBeInTheDocument();
  });

  describe("a game of the final", () => {
    const starter = (id: string, readyIn: number, isNext = false) => ({
      id,
      name: `Pitcher ${id}`,
      daysSincePitching: 3 - readyIn,
      readyIn,
      season: { outsPitched: 27, earnedRuns: 3, strikeouts: 11 },
      isRested: readyIn === 0,
      isNext,
    });

    beforeEach(() => {
      vi.mocked(loadLeagueGame).mockResolvedValue({
        ...openGame,
        playoff: {
          round: "final",
          name: "The final, game 2",
          number: 2,
          bestOf: 3,
          story: "Owls lead 1–0.",
        },
        playersSide: 1,
      });
      vi.mocked(loadStarterChoices).mockResolvedValue([
        starter("a", 1),
        starter("b", 0, true),
        starter("c", 0),
      ]);
    });

    it("lets the player choose a rested starter first", async () => {
      openPage({ choice: "manage" });
      expect(await screen.findByRole("radio", { name: /Pitcher b/ })).toBeChecked();
      const tired = screen.getByRole("radio", { name: /Pitcher a/ });
      expect(tired).toBeDisabled();
      expect(tired.closest("label")).toHaveTextContent("3.00 ERA, 9.0 IP, 11 K");
      expect(tired.closest("label")).toHaveTextContent("Pitched 2 days ago, ready for game 3");
      expect(screen.getByText("The final, game 2. Owls lead 1–0.")).toBeInTheDocument();
      // Managing was chosen already, on the page before.
      expect(screen.queryByRole("button", { name: /Watch/ })).not.toBeInTheDocument();
      expect(setUpLeagueGame).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole("radio", { name: /Pitcher c/ }));
      fireEvent.click(screen.getByRole("button", { name: /Manager Mode/ }));
      await screen.findByTestId("game");
      expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", {
        managedTeam: 1,
        starterId: "c",
      });
    });

    it("doesn't ask again for a game that has begun", async () => {
      vi.mocked(keptLeagueGame).mockReturnValue({ inning: 3, score: [0, 1], choice: "manage" });
      openPage({ choice: "manage" });
      await screen.findByTestId("game");
      expect(loadStarterChoices).not.toHaveBeenCalled();
    });

    it("continues with the player's own team", async () => {
      vi.mocked(keptLeagueGame).mockReturnValue({ inning: 3, score: [0, 1], choice: "manage" });
      vi.mocked(continueLeagueGame).mockReturnValue(true);
      openPage(null, "s_1:final:2");
      await screen.findByTestId("game");
      expect(continueLeagueGame).toHaveBeenCalledWith("s_1:final:2", 1);
    });

    it("doesn't ask when the player's team isn't in it", async () => {
      vi.mocked(loadLeagueGame).mockResolvedValue({
        ...openGame,
        playoff: { round: "final", name: "The final, game 1", number: 1, bestOf: 3, story: "" },
        playersSide: null,
      });
      openPage({ choice: "watch" });
      await screen.findByTestId("game");
      expect(loadStarterChoices).not.toHaveBeenCalled();
    });
  });
});
