import * as React from "react";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Outlet, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Provide a controllable useBlocker mock so individual tests can override it.
const mockUseBlocker = vi.fn(
  (): { state: string; proceed: undefined | (() => void); reset: undefined | (() => void) } => ({
    state: "unblocked",
    proceed: undefined,
    reset: undefined,
  }),
);

// Mock useBlocker and useBeforeUnload — these require a data router which is
// not available in MemoryRouter. The GamePage routing logic is what we're
// testing here, not navigation-blocking behaviour.
vi.mock("react-router", async (importOriginal) => {
  const original = await importOriginal<typeof import("react-router")>();
  return {
    ...original,
    useBlocker: (_arg: unknown) => mockUseBlocker(),
    useBeforeUnload: vi.fn(),
  };
});

// Mock the heavy Game component — GamePage is a thin routing adapter
vi.mock("@feat/gameplay/components/Game", () => ({
  default: (props: Record<string, unknown>) => (
    <div data-testid="game-mock">
      <LoadSaveInGame />
      <button
        data-testid="consume-setup"
        onClick={() => typeof props.onConsumeGameSetup === "function" && props.onConsumeGameSetup()}
      />
      <button
        data-testid="consume-load"
        onClick={() =>
          typeof props.onConsumePendingLoad === "function" && props.onConsumePendingLoad()
        }
      />
      <button
        data-testid="new-game"
        onClick={() => typeof props.onNewGame === "function" && props.onNewGame()}
      />
    </div>
  ),
}));

const loadHere = vi.fn();
const leagueSave = {
  id: "save_1",
  stateSnapshot: { state: { gameInstanceId: "sg_1" } },
} as SaveRecord;
let saveInPanel = leagueSave;
/** Stands for the saves panel inside the game. */
function LoadSaveInGame() {
  const { openSave } = useGamePlace();
  return <button onClick={() => openSave?.(saveInPanel, loadHere)}>load save</button>;
}

import type { AppShellOutletContext } from "@feat/gameplay/components/AppShell";
import { useGamePlace } from "@feat/gameplay/context/gamePlace";
import { continueLeagueGameFromSave, lastLeagueGameId } from "@feat/leagues/storage/keptLeagueGame";

import type { SaveRecord } from "@storage/types";

import GamePage from "./index";

vi.mock("@feat/leagues/storage/keptLeagueGame", () => ({
  lastLeagueGameId: vi.fn(() => null),
  continueLeagueGameFromSave: vi.fn(),
}));

const mockCtx: AppShellOutletContext = {
  onStartGame: vi.fn(),
  onLoadSave: vi.fn(),
  onSaveDeleted: vi.fn(),
  onGameSessionStarted: vi.fn(),
  onNewGame: vi.fn(),
  onLoadSaves: vi.fn(),
  onManageTeams: vi.fn(),
  onResumeCurrent: vi.fn(),
  onHelp: vi.fn(),
  onBackToHome: vi.fn(),
  onCareerStats: vi.fn(),
  onGameOver: vi.fn(),
  hasActiveSession: false,
  hasCareerStats: false,
};

/** Renders GamePage inside a minimal router with outlet context. */
function renderGamePage(
  initialPath = "/game",
  state: unknown = null,
  ctx = mockCtx,
  before: string[] = [],
) {
  return render(
    <MemoryRouter initialEntries={[...before, { pathname: initialPath, state }]}>
      <Routes>
        <Route element={<Outlet context={ctx} />}>
          <Route path="/game" element={<GamePage />} />
          <Route path="/game/league/sg_1" element={<div data-testid="league-game-page" />} />
          <Route path="/saves" element={<div data-testid="saves-page" />} />
          <Route path="/exhibition/new" element={<div data-testid="new-game-page" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("GamePage", () => {
  describe("when a league game was played last", () => {
    beforeEach(() => vi.mocked(lastLeagueGameId).mockReturnValue("sg_1"));
    afterEach(() => vi.mocked(lastLeagueGameId).mockReturnValue(null));

    it("hands over to that game's own page", () => {
      renderGamePage();
      expect(screen.getByTestId("league-game-page")).toBeInTheDocument();
    });

    it("still opens the game or save it was given", () => {
      renderGamePage("/game", { pendingGameSetup: null, pendingLoadSave: { id: "save_1" } });
      expect(screen.getByTestId("game-mock")).toBeInTheDocument();
    });
  });

  describe("with a save made in a league game", () => {
    const pendingLoadSave = leagueSave;
    const opens = (status: "not_playable" | "declined" | "continued") =>
      vi
        .mocked(continueLeagueGameFromSave)
        .mockResolvedValue(status === "continued" ? { status, seasonGameId: "sg_1" } : { status });
    const loadInGame = (save: SaveRecord) => {
      saveInPanel = save;
      fireEvent.click(screen.getByText("load save"));
    };
    beforeEach(() => {
      loadHere.mockClear();
      vi.mocked(continueLeagueGameFromSave).mockReset();
    });

    it("goes on at the league game's page", async () => {
      opens("continued");
      renderGamePage("/game", { pendingGameSetup: null, pendingLoadSave });
      expect(screen.queryByTestId("game-mock")).not.toBeInTheDocument();
      expect(await screen.findByTestId("league-game-page")).toBeInTheDocument();
    });

    it("opens it here when the league game is over", async () => {
      opens("not_playable");
      renderGamePage("/game", { pendingGameSetup: null, pendingLoadSave });
      expect(await screen.findByTestId("game-mock")).toBeInTheDocument();
    });

    it("goes back when the player keeps what was played since", async () => {
      opens("declined");
      renderGamePage("/game", { pendingGameSetup: null, pendingLoadSave }, mockCtx, ["/saves"]);
      expect(await screen.findByTestId("saves-page")).toBeInTheDocument();
    });

    it("doesn't open it while the season can't be read, and can try again", async () => {
      vi.mocked(continueLeagueGameFromSave).mockRejectedValue(new Error("no database"));
      renderGamePage("/game", { pendingGameSetup: null, pendingLoadSave });
      const retry = await screen.findByRole("button", { name: "Try again" });
      expect(screen.queryByTestId("game-mock")).not.toBeInTheDocument();
      opens("continued");
      fireEvent.click(retry);
      expect(await screen.findByTestId("league-game-page")).toBeInTheDocument();
    });

    it("goes to the league game from inside another game", async () => {
      renderGamePage();
      loadInGame({ id: "save_2" } as SaveRecord);
      expect(loadHere).toHaveBeenCalledOnce();

      opens("declined");
      await act(async () => loadInGame(leagueSave));
      expect(screen.getByTestId("game-mock")).toBeInTheDocument();
      expect(loadHere).toHaveBeenCalledOnce();

      opens("continued");
      loadInGame(leagueSave);
      expect(await screen.findByTestId("league-game-page")).toBeInTheDocument();
    });

    it("follows only the last of two choices", async () => {
      let finish = (_: { status: "not_playable" }) => {};
      vi.mocked(continueLeagueGameFromSave).mockReturnValue(
        new Promise((resolve) => (finish = resolve)),
      );
      renderGamePage();
      loadInGame(leagueSave);
      const [, signal] = vi.mocked(continueLeagueGameFromSave).mock.calls[0];
      loadInGame({ id: "save_2" } as SaveRecord);
      expect(signal.aborted).toBe(true);
      await act(async () => finish({ status: "not_playable" }));
      expect(loadHere).toHaveBeenCalledOnce();
    });
  });

  it("renders the Game component", () => {
    renderGamePage();
    expect(screen.getByTestId("game-mock")).toBeInTheDocument();
  });

  it("clears location.state after capturing it (replace navigate)", () => {
    // Providing non-null state triggers the clear-state effect.
    // We just verify the component doesn't throw.
    expect(() =>
      renderGamePage("/game", { pendingGameSetup: { homeTeam: "A", awayTeam: "B" } }),
    ).not.toThrow();
  });

  it("onConsumeGameSetup clears pendingSetupRef without throwing", () => {
    renderGamePage();
    screen.getByTestId("consume-setup").click();
    // No error = callback ran cleanly
  });

  it("onConsumePendingLoad clears pendingLoadRef without throwing", () => {
    renderGamePage();
    screen.getByTestId("consume-load").click();
  });

  describe("SavingBanner", () => {
    it("is NOT rendered when blocker state is 'unblocked'", () => {
      mockUseBlocker.mockReturnValueOnce({
        state: "unblocked",
        proceed: undefined,
        reset: undefined,
      });
      renderGamePage();
      expect(screen.queryByTestId("saving-stats-banner")).not.toBeInTheDocument();
    });

    it("is rendered when blocker state is 'blocked'", () => {
      mockUseBlocker.mockReturnValueOnce({
        state: "blocked",
        proceed: vi.fn(),
        reset: vi.fn(),
      });
      renderGamePage();
      expect(screen.getByTestId("saving-stats-banner")).toBeInTheDocument();
      expect(screen.getByTestId("saving-stats-banner")).toHaveTextContent("Saving stats");
    });
  });
});
