import * as React from "react";

import { hasGameToResume } from "@feat/gameplay/utils/gameToResume";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useOutletContext } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@feat/gameplay/hooks/useHomeScreenMusic", () => ({ useHomeScreenMusic: vi.fn() }));
vi.mock("@feat/gameplay/utils/gameToResume", () => ({ hasGameToResume: vi.fn() }));
vi.mock("@storage/db", () => ({
  getDb: vi.fn().mockResolvedValue({
    completedGames: {
      findOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue(null) })),
    },
  }),
}));

import type { AppShellOutletContext } from "./index";

/**
 * Inline route elements that consume AppShell's outlet context.
 * These mirror the HomeRoute / TeamsRoute / GameRoute in router.tsx
 * without depending on the full application router.
 */
function HomeRouteEl() {
  const ctx = useOutletContext<AppShellOutletContext>();
  return (
    <div data-testid="home-screen-mock">
      <button onClick={ctx.onNewGame}>New Game</button>
      <button onClick={ctx.onLoadSaves}>Load Saved Game</button>
      <button onClick={ctx.onManageTeams}>Manage Teams</button>
      {ctx.hasActiveSession && (
        <button onClick={ctx.onResumeCurrent} data-testid="resume-current-mock">
          Resume
        </button>
      )}
      <button onClick={ctx.onHelp} data-testid="help-mock">
        Help
      </button>
      <button onClick={ctx.onContact} data-testid="contact-mock">
        Contact
      </button>
      {ctx.hasCareerStats && (
        <button onClick={ctx.onCareerStats} data-testid="career-stats-mock">
          Career Stats
        </button>
      )}
    </div>
  );
}

function SavesRouteEl() {
  const ctx = useOutletContext<AppShellOutletContext>();
  return (
    <div data-testid="saves-mock">
      {ctx.hasActiveSession && <span data-testid="back-to-game-mock" />}
      <button onClick={ctx.onSaveDeleted}>Delete</button>
      <button onClick={ctx.onBackToHome}>Home</button>
    </div>
  );
}

function TeamsRouteEl() {
  const ctx = useOutletContext<AppShellOutletContext>();
  return (
    <div data-testid="manage-teams-screen-mock">
      <button onClick={ctx.onBackToHome}>Back</button>
    </div>
  );
}

/**
 * Simulates what GamePage does: consumes outlet context callbacks and exposes
 * buttons for test interaction.
 */
function GameRouteEl() {
  const ctx = useOutletContext<AppShellOutletContext>();
  return (
    <div data-testid="game-page-mock">
      <button onClick={ctx.onBackToHome} data-testid="back-to-home-mock">
        Back to Home
      </button>
      <button onClick={() => ctx.onGameSessionStarted()} data-testid="game-session-started-mock">
        Session Started
      </button>
      <button onClick={ctx.onGameOver} data-testid="game-over-mock">
        Game Over
      </button>
    </div>
  );
}

import AppShell from "./index";

/** Renders AppShell inside MemoryRouter with proper child routes at the given initial path. */
function renderAppShell(initialPath = "/") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/" element={<AppShell />}>
          <Route index element={<HomeRouteEl />} />
          <Route path="game" element={<GameRouteEl />} />
          <Route path="teams/*" element={<TeamsRouteEl />} />
          <Route path="exhibition/new" element={<div data-testid="exhibition-mock" />} />
          <Route path="saves" element={<SavesRouteEl />} />
          <Route path="help" element={<div data-testid="help-page-mock" />} />
          <Route path="contact" element={<div data-testid="contact-page-mock" />} />
          <Route path="stats" element={<div data-testid="stats-page-mock" />} />
          <Route path="leagues" element={<div data-testid="leagues-page-mock" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(hasGameToResume).mockResolvedValue(false);
    localStorage.clear();
    sessionStorage.clear();
    HTMLDialogElement.prototype.showModal = vi.fn().mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute("open", "");
    });
    HTMLDialogElement.prototype.close = vi.fn().mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute("open");
    });
  });

  it("does NOT show Career Stats on home when no completed games exist", () => {
    renderAppShell("/");
    expect(screen.queryByTestId("career-stats-mock")).not.toBeInTheDocument();
  });

  it("does NOT call getDb when the initial route is not /", async () => {
    const { getDb } = await import("@storage/db");
    renderAppShell("/game");
    // Allow any microtasks to flush
    await new Promise((r) => setTimeout(r, 0));
    expect(getDb).not.toHaveBeenCalled();
  });

  it("shows Career Stats on home when completed games exist", async () => {
    const { getDb } = await import("@storage/db");
    vi.mocked(getDb).mockResolvedValueOnce({
      completedGames: {
        findOne: vi.fn(() => ({ exec: vi.fn().mockResolvedValue({ id: "g1" }) })),
      },
    } as never);

    renderAppShell("/");
    expect(await screen.findByTestId("career-stats-mock")).toBeInTheDocument();
  });

  it("shows Career Stats after game over and navigates to /stats when clicked", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("game-over-mock"));
    await user.click(screen.getByTestId("back-to-home-mock"));
    await user.click(await screen.findByTestId("career-stats-mock"));
    expect(screen.getByTestId("stats-page-mock")).toBeInTheDocument();
  });

  it("renders the Home screen by default", () => {
    renderAppShell("/");
    expect(screen.getByTestId("home-screen-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("manage-teams-screen-mock")).not.toBeInTheDocument();
  });

  it("clicking New Game navigates away from home", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByRole("button", { name: /new game/i }));
    // Home screen disappears; we're on /exhibition/new
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("clicking Load Saved Game navigates to /saves (not /game)", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByRole("button", { name: /load saved game/i }));
    // GamePage must NOT be visible (saves page, not game)
    expect(screen.queryByTestId("game-page-mock")).not.toBeInTheDocument();
    // Home screen disappears
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("clicking Manage Teams transitions to the Manage Teams screen", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByRole("button", { name: /manage teams/i }));
    expect(screen.getByTestId("manage-teams-screen-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("/teams/new path shows the Manage Teams screen", () => {
    renderAppShell("/teams/new");
    expect(screen.getByTestId("manage-teams-screen-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("/teams/:id/edit path shows the Manage Teams screen", () => {
    renderAppShell("/teams/some-team-id/edit");
    expect(screen.getByTestId("manage-teams-screen-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("GamePage renders at /game route", () => {
    renderAppShell("/game");
    expect(screen.getByTestId("game-page-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("GamePage receives onBackToHome callback via outlet context", () => {
    renderAppShell("/game");
    expect(screen.getByTestId("back-to-home-mock")).toBeInTheDocument();
  });

  it("onBackToHome from GamePage routes back to the Home screen", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("back-to-home-mock"));
    expect(screen.getByTestId("home-screen-mock")).toBeInTheDocument();
    // GamePage is unmounted — it is a real route element now
    expect(screen.queryByTestId("game-page-mock")).not.toBeInTheDocument();
  });

  it("Resume button does NOT appear after visiting game route without starting a session", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("back-to-home-mock"));
    // Back to home — but no game session was actually started
    expect(screen.queryByTestId("resume-current-mock")).not.toBeInTheDocument();
  });

  it("Resume button appears after onGameSessionStarted fires", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    // Simulate GamePage reporting a real game started via outlet context
    await user.click(screen.getByTestId("game-session-started-mock"));
    await user.click(screen.getByTestId("back-to-home-mock"));
    expect(screen.getByTestId("resume-current-mock")).toBeInTheDocument();
  });

  it("clicking Resume navigates back to game screen", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("game-session-started-mock"));
    await user.click(screen.getByTestId("back-to-home-mock"));
    await user.click(screen.getByTestId("resume-current-mock"));
    expect(screen.getByTestId("game-page-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("clicking Help navigates away from home (to /help)", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByTestId("help-mock"));
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  it("still offers Resume after the help, which reloads the app", async () => {
    const user = userEvent.setup();
    const { unmount } = renderAppShell("/game");
    await user.click(screen.getByTestId("game-session-started-mock"));
    await user.click(screen.getByTestId("back-to-home-mock"));
    await user.click(screen.getByTestId("help-mock"));
    unmount();
    renderAppShell("/");
    expect(screen.getByTestId("resume-current-mock")).toBeInTheDocument();
  });

  describe("after a reload, when no game has been played on this page", () => {
    it("offers Resume while the game page would go on with a game", async () => {
      vi.mocked(hasGameToResume).mockResolvedValue(true);
      renderAppShell("/");
      expect(await screen.findByTestId("resume-current-mock")).toBeInTheDocument();
    });

    it("takes Resume away when that game is gone", async () => {
      sessionStorage.setItem("resumeAfterHelp", "1");
      renderAppShell("/");
      expect(screen.getByTestId("resume-current-mock")).toBeInTheDocument();
      await waitFor(() =>
        expect(screen.queryByTestId("resume-current-mock")).not.toBeInTheDocument(),
      );
    });

    it("keeps what it knew when the lookup fails", async () => {
      sessionStorage.setItem("resumeAfterHelp", "1");
      vi.mocked(hasGameToResume).mockRejectedValue(new Error("no storage"));
      renderAppShell("/");
      await waitFor(() => expect(hasGameToResume).toHaveBeenCalled());
      await act(async () => {});
      expect(screen.getByTestId("resume-current-mock")).toBeInTheDocument();
    });

    it("drops an answer that comes after the page was left for a game", async () => {
      let answer: (found: boolean) => void = () => {};
      vi.mocked(hasGameToResume).mockReturnValueOnce(new Promise((done) => (answer = done)));
      const user = userEvent.setup();
      renderAppShell("/");
      await waitFor(() => expect(hasGameToResume).toHaveBeenCalledTimes(1));
      await user.click(screen.getByRole("button", { name: /load saved game/i }));
      await waitFor(() => expect(hasGameToResume).toHaveBeenCalledTimes(2));
      await act(async () => answer(true));
      expect(screen.queryByTestId("back-to-game-mock")).not.toBeInTheDocument();
    });

    it("takes the way back off the saves page when its save is deleted", async () => {
      vi.mocked(hasGameToResume).mockResolvedValue(true);
      const user = userEvent.setup();
      renderAppShell("/saves");
      expect(await screen.findByTestId("back-to-game-mock")).toBeInTheDocument();
      vi.mocked(hasGameToResume).mockResolvedValue(false);
      await user.click(screen.getByRole("button", { name: "Delete" }));
      await waitFor(() =>
        expect(screen.queryByTestId("back-to-game-mock")).not.toBeInTheDocument(),
      );
    });

    it("doesn't ask about a game that has just ended, whose save may still say otherwise", async () => {
      vi.mocked(hasGameToResume).mockResolvedValue(true);
      const user = userEvent.setup();
      renderAppShell("/game");
      await user.click(screen.getByTestId("game-session-started-mock"));
      await user.click(screen.getByTestId("game-over-mock"));
      await user.click(screen.getByTestId("back-to-home-mock"));
      expect(hasGameToResume).not.toHaveBeenCalled();
      expect(screen.queryByTestId("resume-current-mock")).not.toBeInTheDocument();
    });
  });

  it("clicking Contact navigates away from home (to /contact)", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByTestId("contact-mock"));
    expect(screen.getByTestId("contact-page-mock")).toBeInTheDocument();
    expect(screen.queryByTestId("home-screen-mock")).not.toBeInTheDocument();
  });

  // Volume bar tests
  it("renders the volume bar on the home route", () => {
    renderAppShell("/");
    expect(screen.getByTestId("app-volume-bar")).toBeInTheDocument();
  });

  it("renders the volume bar on the /saves route", () => {
    renderAppShell("/saves");
    expect(screen.getByTestId("app-volume-bar")).toBeInTheDocument();
  });

  it("renders the volume bar on the /help route", () => {
    renderAppShell("/help");
    expect(screen.getByTestId("app-volume-bar")).toBeInTheDocument();
  });

  it("does NOT render the volume bar on the /game route", () => {
    renderAppShell("/game");
    expect(screen.queryByTestId("app-volume-bar")).not.toBeInTheDocument();
  });

  it("volume bar contains announcement and music volume sliders", () => {
    renderAppShell("/");
    expect(screen.getByRole("slider", { name: /announcement volume/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /music volume/i })).toBeInTheDocument();
  });

  it("shows the global menu trigger on home and game routes", () => {
    const { unmount } = renderAppShell("/");
    expect(screen.getByTestId("global-menu-trigger")).toBeInTheDocument();
    unmount();
    renderAppShell("/game");
    expect(screen.getByTestId("global-menu-trigger")).toBeInTheDocument();
  });

  it("opens menu and navigates to leagues", async () => {
    const user = userEvent.setup();
    renderAppShell("/");
    await user.click(screen.getByTestId("global-menu-trigger"));
    await user.click(screen.getByTestId("global-menu-item-leagues"));
    expect(screen.getByTestId("leagues-page-mock")).toBeInTheDocument();
  });

  it("marks the current route in the global menu", async () => {
    const user = userEvent.setup();
    renderAppShell("/saves");
    await user.click(screen.getByTestId("global-menu-trigger"));
    expect(screen.getByTestId("global-menu-item-saves")).toHaveAttribute("aria-current", "page");
  });

  it("shows active game section in the global menu when a session exists", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("game-session-started-mock"));
    await user.click(screen.getByTestId("back-to-home-mock"));
    await user.click(screen.getByTestId("global-menu-trigger"));
    expect(screen.getByTestId("global-menu-item-resume")).toBeInTheDocument();
  });

  it("checks resumable game when opening menu on non-home routes", async () => {
    vi.mocked(hasGameToResume).mockResolvedValue(true);
    const user = userEvent.setup();
    renderAppShell("/teams");
    await user.click(screen.getByTestId("global-menu-trigger"));
    expect(await screen.findByTestId("global-menu-item-resume")).toBeInTheDocument();
  });

  it("keeps the player on the current game route when selecting resume in-game", async () => {
    const user = userEvent.setup();
    renderAppShell("/game");
    await user.click(screen.getByTestId("game-session-started-mock"));
    await user.click(screen.getByTestId("global-menu-trigger"));
    await user.click(screen.getByTestId("global-menu-item-resume"));
    expect(screen.getByTestId("game-page-mock")).toBeInTheDocument();
  });
});
