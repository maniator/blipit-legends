import * as React from "react";

import { useGamePlace } from "@feat/gameplay/context/gamePlace";
import { continueLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { loadLeagueGame, setUpLeagueGame } from "@feat/leagues/utils/leagueGame";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, Outlet, RouterProvider } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ExhibitionGameSetup, SaveRecord } from "@storage/types";

import LeagueGamePage from "./index";

vi.mock("@storage/db", () => ({ getDb: vi.fn().mockResolvedValue({}) }));
vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({ continueLeagueGame: vi.fn() }));
vi.mock("@feat/leagues/utils/leagueGame", () => ({
  loadLeagueGame: vi.fn(),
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
        <button onClick={() => openSave?.(save)}>load a save</button>
      </div>
    );
  },
}));

const openGame = { seasonId: "s_1", awayName: "Owls", homeName: "Foxes", status: "open" } as const;

const openPage = (
  state: unknown = null,
  id = "sg_1",
  loadSlowPage: () => Promise<null> = async () => null,
) => {
  const ctx = { onGameSessionStarted: vi.fn(), onGameOver: vi.fn() };
  const router = createMemoryRouter(
    [
      {
        element: <Outlet context={ctx} />,
        children: [
          { path: "/game/league/:seasonGameId", element: <LeagueGamePage /> },
          { path: "/slow", loader: loadSlowPage, element: <div data-testid="elsewhere" /> },
          { path: "*", element: <div data-testid="elsewhere" /> },
        ],
      },
    ],
    { initialEntries: [{ pathname: `/game/league/${id}`, state }] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(loadLeagueGame).mockResolvedValue({ ...openGame, playersSide: 1 });
  vi.mocked(setUpLeagueGame).mockImplementation(async (_db, id) => {
    return { seed: `seed of ${id}` } as ExhibitionGameSetup;
  });
  vi.mocked(continueLeagueGame).mockReturnValue(false);
});

describe("LeagueGamePage", () => {
  it.each([
    ["manage", 1],
    ["watch", null],
  ])("starts the game when the player chose to %s", async (choice, managedTeam) => {
    const router = openPage({ choice });
    expect(await screen.findByTestId("game")).toHaveAttribute("data-seed", "seed of sg_1");
    expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", managedTeam);

    // A reload keeps the state, and must not start the game a second time.
    fireEvent.click(screen.getByText("started"));
    await waitFor(() => expect(router.state.location.state).toBeNull());
    expect(screen.getByTestId("game")).toBeInTheDocument();
    expect(setUpLeagueGame).toHaveBeenCalledTimes(1);
  });

  it("continues the game that was left when it is opened by its address", async () => {
    vi.mocked(continueLeagueGame).mockReturnValue(true);
    openPage();
    expect(await screen.findByTestId("game")).toHaveAttribute("data-seed", "continued");
    expect(continueLeagueGame).toHaveBeenCalledWith("sg_1");
    expect(setUpLeagueGame).not.toHaveBeenCalled();
  });

  it("asks before it starts a game that is opened by its address", async () => {
    openPage();
    expect(await screen.findByRole("heading", { name: "Owls @ Foxes" })).toHaveFocus();
    expect(screen.queryByTestId("game")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Manager Mode/ }));
    await screen.findByTestId("game");
    expect(setUpLeagueGame).toHaveBeenCalledWith(expect.anything(), "sg_1", 1);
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
    fireEvent.click(screen.getByRole("button", { name: "Go to the schedule" }));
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

  it("does not hold up a Back that is still loading its page", async () => {
    let finishLoading = () => {};
    const loading = new Promise<null>((resolve) => (finishLoading = () => resolve(null)));
    const router = openPage({ choice: "watch" }, "sg_1", () => loading);
    await screen.findByTestId("game");
    void router.navigate("/slow");
    await waitFor(() => expect(router.state.navigation.state).toBe("loading"));

    fireEvent.click(screen.getByText("started"));
    finishLoading();
    expect(await screen.findByTestId("elsewhere")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/slow");
  });

  it("starts over for another league game", async () => {
    const router = openPage({ choice: "watch" });
    await screen.findByTestId("game");
    await router.navigate("/game/league/sg_2", { state: { choice: "watch" } });
    await waitFor(() =>
      expect(screen.getByTestId("game")).toHaveAttribute("data-seed", "seed of sg_2"),
    );
  });
});
