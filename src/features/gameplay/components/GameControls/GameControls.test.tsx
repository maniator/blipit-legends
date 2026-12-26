import * as React from "react";

import { GamePlaceProvider } from "@feat/gameplay/context/gamePlace";
import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { AWAY_AFTER_MS } from "@feat/gameplay/hooks/useAway";
import { cancelAnnouncements, playVictoryFanfare, stopTune } from "@feat/gameplay/utils/announce";
import { decisionHelp } from "@feat/help/helpAddress";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import GameControls from ".";

vi.mock("@feat/gameplay/utils/announce", () => ({
  playDecisionChime: vi.fn(),
  setAnnouncementVolume: vi.fn(),
  setAlertVolume: vi.fn(),
  getAnnouncementVolume: vi.fn().mockReturnValue(1),
  getAlertVolume: vi.fn().mockReturnValue(1),
  announce: vi.fn(),
  cancelAnnouncements: vi.fn(),
  isSpeechPending: vi.fn().mockReturnValue(false),
  setAnnouncementsSuppressed: vi.fn(),
  setBoothTalking: vi.fn(),
  isBoothTalking: vi.fn().mockReturnValue(false),
  canAnnounce: vi.fn().mockReturnValue(true),
  setSpeechRate: vi.fn(),
  playVictoryFanfare: vi.fn(),
  play7thInningStretch: vi.fn(),
  stopTune: vi.fn(),
}));

const onLoaded = vi.hoisted(() => vi.fn());
vi.mock("@feat/saves/components/SavesModal", () => ({
  default: (props: {
    managedTeam: unknown;
    onLoadSave?: (slot: unknown, onLoaded: () => void) => void;
  }) => (
    <button
      data-managed-team={String(props.managedTeam)}
      onClick={() => props.onLoadSave?.({ id: "save_1" }, onLoaded)}
    >
      Load test save
    </button>
  ),
}));

vi.mock("@feat/saves/hooks/useSaveStore", () => ({
  useSaveStore: vi.fn(() => ({
    saves: [],
    createSave: vi.fn().mockResolvedValue("save_1"),
    appendEvents: vi.fn().mockResolvedValue(undefined),
    updateProgress: vi.fn().mockResolvedValue(undefined),
    deleteSave: vi.fn().mockResolvedValue(undefined),
    exportRxdbSave: vi.fn().mockResolvedValue("{}"),
    importRxdbSave: vi.fn().mockResolvedValue(undefined),
  })),
}));

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(),
}));

vi.mock("@feat/customTeams/storage/customTeamStore", () => ({
  CustomTeamStore: {
    getCustomTeam: vi.fn().mockResolvedValue(null),
    listCustomTeams: vi.fn().mockResolvedValue([]),
    createCustomTeam: vi.fn().mockResolvedValue("ct_test"),
    updateCustomTeam: vi.fn().mockResolvedValue(undefined),
    deleteCustomTeam: vi.fn().mockResolvedValue(undefined),
    archiveCustomTeam: vi.fn().mockResolvedValue(undefined),
    unarchiveCustomTeam: vi.fn().mockResolvedValue(undefined),
  },
  makeCustomTeamStore: vi.fn(),
}));

const renderWithContext = (ui: React.ReactElement, ctx: ContextValue = makeContextValue()) =>
  render(<GameContext.Provider value={ctx}>{ui}</GameContext.Provider>);

describe("GameControls", () => {
  beforeEach(() => {
    localStorage.clear();
    // Default: empty teams list (most tests don't check team-name resolution).
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });
  });

  it("loading a save calls onLoadSave", async () => {
    const onLoadSave = vi.fn();
    renderWithContext(<GameControls gameStarted onLoadSave={onLoadSave} />);
    await userEvent.click(await screen.findByText("Load test save"));
    expect(onLoadSave).toHaveBeenCalledWith({ id: "save_1" });
  });

  it.each([
    { kind: "ibb" as const, managed: "0", skipped: true },
    { kind: "ibb_or_steal" as const, managed: "0", skipped: true },
    { kind: "ibb" as const, managed: "1", skipped: false },
  ])(
    "team $managed managed, team 0 at bat: open $kind prompt dropped = $skipped",
    ({ kind, managed, skipped }) => {
      localStorage.setItem("managerMode", "true");
      localStorage.setItem("managedTeam", managed);
      const pendingDecision = (
        kind === "ibb" ? { kind } : { kind, base: 0, successPct: 80 }
      ) as ContextValue["pendingDecision"];
      const dispatch = vi.fn();
      renderWithContext(
        <GameControls gameStarted />,
        makeContextValue({ atBat: 0, pendingDecision, dispatch }),
      );
      const skips = dispatch.mock.calls.filter(([action]) => action.type === "skip_decision");
      expect(skips).toHaveLength(skipped ? 1 : 0);
    },
  );

  it("does NOT show Batter Up button (removed in favor of Play ball dialog)", () => {
    renderWithContext(<GameControls />, makeContextValue({ gameOver: false }));
    expect(screen.queryByRole("button", { name: /batter up/i })).not.toBeInTheDocument();
  });

  it("shows Manager Mode checkbox when gameStarted=true", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue());
    expect(screen.getByRole("checkbox", { name: /manager mode/i })).toBeInTheDocument();
  });

  it("does NOT show Manager Mode checkbox when gameStarted=false", () => {
    renderWithContext(<GameControls gameStarted={false} />);
    expect(screen.queryByRole("checkbox", { name: /manager mode/i })).not.toBeInTheDocument();
  });

  it("does NOT show Manager Mode checkbox when managerModeAllowed=false", () => {
    renderWithContext(<GameControls gameStarted managerModeAllowed={false} />);
    expect(screen.queryByRole("checkbox", { name: /manager mode/i })).not.toBeInTheDocument();
  });

  it("asks a spectator for no decision, whatever another tab has set", async () => {
    localStorage.setItem("managerMode", "true");
    const ctx = makeContextValue({ pendingDecision: { kind: "bunt" } });
    const { unmount } = renderWithContext(<GameControls gameStarted />, ctx);
    expect(await screen.findByTestId("manager-decision-panel")).toBeInTheDocument();
    unmount();
    renderWithContext(<GameControls gameStarted managerModeAllowed={false} />, ctx);
    expect(screen.queryByTestId("manager-decision-panel")).not.toBeInTheDocument();
    expect(localStorage.getItem("managerMode")).toBe("true");
  });

  it("shows Decision Tuning toggle in spectator mode (managerModeAllowed=false, gameStarted=true)", () => {
    renderWithContext(<GameControls gameStarted managerModeAllowed={false} />);
    expect(screen.getByTestId("manager-decision-tuning-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("manager-decision-tuning-toggle").textContent).toMatch(
      /Simulation Style/,
    );
  });

  it("shows Decision Tuning toggle in manager mode (managerModeAllowed=true, gameStarted=true)", () => {
    renderWithContext(<GameControls gameStarted managerModeAllowed={true} />);
    expect(screen.getByTestId("manager-decision-tuning-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("manager-decision-tuning-toggle").textContent).toMatch(
      /Decision Tuning/,
    );
  });

  it("does NOT show Decision Tuning toggle when gameStarted=false", () => {
    renderWithContext(<GameControls gameStarted={false} />);
    expect(screen.queryByTestId("manager-decision-tuning-toggle")).not.toBeInTheDocument();
  });

  it("shows volume sliders", () => {
    renderWithContext(<GameControls />);
    expect(screen.getByRole("slider", { name: /announcement volume/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /music volume/i })).toBeInTheDocument();
  });

  it("shows speed slider", () => {
    renderWithContext(<GameControls />);
    expect(screen.getByRole("slider", { name: /game speed/i })).toBeInTheDocument();
  });

  it("enabling Manager Mode requests notification permission", async () => {
    (Notification as any).permission = "default";
    const requestPermission = vi.fn().mockResolvedValue("granted");
    (Notification as any).requestPermission = requestPermission;
    const user = userEvent.setup();
    renderWithContext(<GameControls gameStarted />, makeContextValue());
    await user.click(screen.getByRole("checkbox", { name: /manager mode/i }));
    expect(requestPermission).toHaveBeenCalled();
    (Notification as any).permission = "granted";
  });

  it("changing speed slider updates the value", () => {
    renderWithContext(<GameControls />);
    const slider = screen.getByRole("slider", { name: /game speed/i });
    fireEvent.change(slider, { target: { value: "2" } });
    expect((slider as HTMLInputElement).value).toBe("2");
  });

  it("changing announcement volume slider fires handler", () => {
    renderWithContext(<GameControls />);
    const slider = screen.getByRole("slider", { name: /announcement volume/i });
    fireEvent.change(slider, { target: { value: "0.5" } });
    expect((slider as HTMLInputElement).value).toBe("0.5");
  });

  it("changing music volume slider fires handler", () => {
    renderWithContext(<GameControls />);
    const slider = screen.getByRole("slider", { name: /music volume/i });
    fireEvent.change(slider, { target: { value: "0.3" } });
    expect((slider as HTMLInputElement).value).toBe("0.3");
  });

  const nameTeams = () =>
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [
        {
          id: "ct_yankees",
          name: "Yankees",
          city: "",
          abbreviation: "YNK",
          schemaVersion: 1,
          createdAt: "2024-01-01T00:00:00.000Z",
          updatedAt: "2024-01-01T00:00:00.000Z",
          roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
          metadata: { archived: false },
        },
        {
          id: "ct_redsox",
          name: "Red Sox",
          city: "",
          abbreviation: "RSX",
          schemaVersion: 1,
          createdAt: "2024-01-01T00:00:00.000Z",
          updatedAt: "2024-01-01T00:00:00.000Z",
          roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
          metadata: { archived: false },
        },
      ] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

  it("renders team and strategy selectors in manager mode", () => {
    localStorage.setItem("managerMode", "true");
    nameTeams();
    renderWithContext(
      <GameControls gameStarted />,
      makeContextValue({ teams: ["ct_yankees", "ct_redsox"] }),
    );
    const selects = screen.getAllByRole("combobox");
    expect(selects.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Yankees")).toBeInTheDocument();
  });

  it("speed slider has correct range", () => {
    renderWithContext(<GameControls />);
    const slider = screen.getByTestId("speed-slider");
    expect(slider).toHaveAttribute("min", "0");
    expect(slider).toHaveAttribute("max", "3");
    expect(slider).toHaveAttribute("step", "1");
  });

  it("can set Instant speed via slider", () => {
    renderWithContext(<GameControls />);
    const slider = screen.getByRole("slider", { name: /game speed/i });
    fireEvent.change(slider, { target: { value: "3" } });
    expect((slider as HTMLInputElement).value).toBe("3");
  });

  describe("isCommitting prop", () => {
    it("Home button is disabled when isCommitting=true", () => {
      renderWithContext(<GameControls onBackToHome={vi.fn()} isCommitting />, makeContextValue());
      expect(screen.getByTestId("back-to-home-button")).toBeDisabled();
    });

    it("Home button is enabled when isCommitting=false", () => {
      renderWithContext(
        <GameControls onBackToHome={vi.fn()} isCommitting={false} />,
        makeContextValue(),
      );
      expect(screen.getByTestId("back-to-home-button")).not.toBeDisabled();
    });

    it("New Game button renders disabled with 'Saving…' label when gameOver=true and isCommitting=true", () => {
      renderWithContext(
        <GameControls onNewGame={vi.fn()} isCommitting />,
        makeContextValue({ gameOver: true }),
      );
      const btn = screen.getByTestId("new-game-button");
      expect(btn).toBeDisabled();
      expect(btn).toHaveTextContent("Saving…");
    });

    it("New Game button renders enabled with 'New Game' label when gameOver=true and isCommitting=false", () => {
      renderWithContext(
        <GameControls onNewGame={vi.fn()} isCommitting={false} />,
        makeContextValue({ gameOver: true }),
      );
      const btn = screen.getByTestId("new-game-button");
      expect(btn).not.toBeDisabled();
      expect(btn).toHaveTextContent("New Game");
    });
  });

  describe("in a league game", () => {
    const openSave = vi.fn();
    const renderLeagueGame = (ui: React.ReactElement, gameOver = false) =>
      renderWithContext(
        <GamePlaceProvider value={{ leadsTo: "schedule", openSave }}>{ui}</GamePlaceProvider>,
        makeContextValue({ gameOver }),
      );

    it("names the schedule as the place the buttons lead to", () => {
      renderLeagueGame(<GameControls onBackToHome={vi.fn()} onNewGame={vi.fn()} />);
      expect(screen.getByTestId("back-to-home-button")).toHaveTextContent("← Schedule");
    });

    const renderManaged = () => {
      nameTeams();
      renderWithContext(
        <GamePlaceProvider value={{ leadsTo: "schedule", openSave }}>
          <GameControls gameStarted leagueTeam={1} />
        </GamePlaceProvider>,
        makeContextValue({ teams: ["ct_yankees", "ct_redsox"] }),
      );
    };

    it("manages the player's own team, whatever the stored setting names", async () => {
      localStorage.setItem("managerMode", "true");
      localStorage.setItem("managedTeam", "0");
      renderManaged();
      expect(screen.getByTestId("managed-team-name")).toHaveTextContent("Red Sox");
      expect(screen.queryByRole("combobox", { name: "Team" })).not.toBeInTheDocument();
      // What a save made now would say.
      expect(await screen.findByText("Load test save")).toHaveAttribute("data-managed-team", "1");
      await userEvent.click(screen.getByRole("button", { name: "Substitution" }));
      expect(screen.getByRole("heading", { name: "Red Sox Substitutions" })).toBeInTheDocument();
    });

    it("names the team before the teams are read, and when it was deleted", () => {
      localStorage.setItem("managerMode", "true");
      renderWithContext(
        <GameControls gameStarted leagueTeam={1} />,
        makeContextValue({
          teams: ["ct_yankees", "ct_redsox"],
          teamLabels: ["Yankees", "Red Sox"],
        }),
      );
      expect(screen.getByTestId("managed-team-name")).toHaveTextContent("Red Sox");
    });

    it("keeps the team when Manager Mode is turned off and on, or another tab picks a team", () => {
      localStorage.setItem("managerMode", "true");
      localStorage.setItem("managedTeam", "1");
      renderManaged();
      const toggle = screen.getByTestId("manager-mode-toggle");
      fireEvent.click(toggle);
      fireEvent.click(toggle);
      expect(screen.getByTestId("managed-team-name")).toHaveTextContent("Red Sox");

      localStorage.setItem("managedTeam", "0");
      act(() => void window.dispatchEvent(new StorageEvent("storage", { key: "managedTeam" })));
      expect(screen.getByTestId("managed-team-name")).toHaveTextContent("Red Sox");
    });

    it.each([
      { asked: { kind: "bunt" as const }, atBat: 0 as const, dropped: true },
      { asked: { kind: "bunt" as const }, atBat: 1 as const, dropped: false },
      { asked: { kind: "defensive_shift" as const }, atBat: 1 as const, dropped: true },
      { asked: { kind: "defensive_shift" as const }, atBat: 0 as const, dropped: false },
    ])(
      "drops a question to the other team ($asked.kind, team $atBat at bat: $dropped)",
      ({ asked, atBat, dropped }) => {
        localStorage.setItem("managerMode", "true");
        const dispatch = vi.fn();
        renderWithContext(
          <GameControls gameStarted leagueTeam={1} />,
          makeContextValue({ atBat, pendingDecision: asked, dispatch }),
        );
        const skips = dispatch.mock.calls.filter(([action]) => action.type === "skip_decision");
        expect(skips).toHaveLength(dropped ? 1 : 0);
      },
    );

    it("has a single way to the schedule once the game is over", () => {
      renderLeagueGame(<GameControls onBackToHome={vi.fn()} onNewGame={vi.fn()} />, true);
      expect(screen.queryByTestId("back-to-home-button")).not.toBeInTheDocument();
      expect(screen.getByTestId("new-game-button")).toHaveTextContent("Back to schedule");
    });

    it.each([
      [true, "0"],
      [false, "null"],
    ])("saves who is managed (Manager Mode allowed: %s)", async (managerModeAllowed, team) => {
      renderLeagueGame(<GameControls gameStarted managerModeAllowed={managerModeAllowed} />);
      expect(await screen.findByText("Load test save")).toHaveAttribute("data-managed-team", team);
    });

    it("hands a loaded save to the page instead of replacing the league game", async () => {
      onLoaded.mockClear();
      const onLoadSave = vi.fn(() => true);
      renderLeagueGame(<GameControls gameStarted onLoadSave={onLoadSave} />);
      fireEvent.click(await screen.findByText("Load test save"));
      expect(openSave).toHaveBeenCalledWith({ id: "save_1" }, expect.any(Function));
      expect(onLoadSave).not.toHaveBeenCalled();
      // The panel must not take the save for the game on screen, or it would write over it.
      expect(onLoaded).not.toHaveBeenCalled();
      openSave.mock.calls[0][1]();
      expect(onLoaded).toHaveBeenCalledOnce();
    });
  });

  it("shows pause/play button when gameStarted=true and game not over", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    expect(screen.getByTestId("pause-play-button")).toBeInTheDocument();
    expect(screen.getByTestId("pause-play-button")).toHaveAttribute("aria-label", "Pause game");
  });

  it("does NOT show pause/play button when gameStarted=false", () => {
    renderWithContext(<GameControls gameStarted={false} />);
    expect(screen.queryByTestId("pause-play-button")).not.toBeInTheDocument();
  });

  it("does NOT show pause/play button when game is over", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: true }));
    expect(screen.queryByTestId("pause-play-button")).not.toBeInTheDocument();
  });

  it("pause button shows Resume label when game is paused", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    const btn = screen.getByTestId("pause-play-button");
    // Click once to pause
    fireEvent.click(btn);
    expect(btn).toHaveAttribute("aria-label", "Resume game");
    expect(btn.querySelector("[data-icon=play]")).toBeInTheDocument();
  });

  it("pause button shows Pause label when game is playing", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    // Fresh render starts unpaused
    const btn = screen.getByTestId("pause-play-button");
    expect(btn).toHaveAttribute("aria-label", "Pause game");
    expect(btn.querySelector("[data-icon=pause]")).toBeInTheDocument();
  });

  it("pausing the game stops the countdown of a waiting decision", async () => {
    localStorage.setItem("managerMode", "true");
    renderWithContext(
      <GameControls gameStarted />,
      makeContextValue({ pendingDecision: { kind: "bunt" } }),
    );
    expect(await screen.findByText(/^auto-skip/)).toBeInTheDocument();

    const pause = screen.getByTestId("pause-play-button");
    fireEvent.click(pause);
    expect(screen.getByText("timer paused")).toBeInTheDocument();

    fireEvent.click(pause);
    expect(screen.getByText(/^auto-skip/)).toBeInTheDocument();
  });

  it.each([
    { managed: "0", fanfares: 0 },
    { managed: "1", fanfares: 1 },
  ])("a 2-5 final with team $managed managed: $fanfares fanfares", ({ managed, fanfares }) => {
    localStorage.setItem("managerMode", "true");
    localStorage.setItem("managedTeam", managed);
    vi.mocked(playVictoryFanfare).mockClear();
    const game = (gameOver: boolean) => (
      <GameContext.Provider value={makeContextValue({ score: [2, 5], gameOver })}>
        <GameControls gameStarted />
      </GameContext.Provider>
    );
    const { rerender } = render(game(false));
    rerender(game(true));
    expect(playVictoryFanfare).toHaveBeenCalledTimes(fanfares);
  });

  it("cuts a tune short when the sound is turned off, and when the game is left", () => {
    const { unmount } = renderWithContext(<GameControls gameStarted />);
    vi.mocked(stopTune).mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Mute music" }));
    expect(stopTune).toHaveBeenCalledOnce();
    unmount();
    expect(stopTune).toHaveBeenCalledTimes(2);
  });

  it("pauses while the page is hidden, and keeps a pause the user chose", () => {
    const setHidden = (hidden: boolean) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
      act(() => void document.dispatchEvent(new Event("visibilitychange")));
      act(() => void vi.advanceTimersByTime(AWAY_AFTER_MS));
    };
    vi.useFakeTimers();
    try {
      renderWithContext(<GameControls gameStarted />);
      const btn = screen.getByTestId("pause-play-button");
      vi.mocked(cancelAnnouncements).mockClear();
      vi.mocked(stopTune).mockClear();
      setHidden(true);
      expect(btn).toHaveAttribute("aria-label", "Resume game");
      expect(cancelAnnouncements).toHaveBeenCalledOnce();
      expect(stopTune).toHaveBeenCalledOnce();
      setHidden(false);
      expect(btn).toHaveAttribute("aria-label", "Pause game");

      fireEvent.click(btn);
      setHidden(true);
      setHidden(false);
      expect(btn).toHaveAttribute("aria-label", "Resume game");
    } finally {
      vi.useRealTimers();
      Reflect.deleteProperty(document, "hidden");
    }
  });

  it("waits while the help is open and carries on when it closes", async () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    const pauseButton = screen.getByTestId("pause-play-button");
    const dialog = await screen.findByTestId<HTMLDialogElement>("instructions-modal");

    fireEvent.click(screen.getByTestId("instructions-help-button"));
    expect(pauseButton).toHaveAttribute("aria-label", "Resume game");
    fireEvent(dialog, new Event("close"));
    expect(pauseButton).toHaveAttribute("aria-label", "Pause game");
  });

  it("explains a waiting question and holds its countdown", async () => {
    localStorage.setItem("managerMode", "true");
    renderWithContext(
      <GameControls gameStarted />,
      makeContextValue({ gameOver: false, pendingDecision: { kind: "bunt" } }),
    );
    await screen.findByTestId("manager-decision-panel");
    fireEvent.click(await screen.findByTestId("instructions-help-button"));
    expect(screen.getByTestId("instructions-frame")).toHaveAttribute("src", decisionHelp("bunt"));
    expect(screen.getByText("timer paused")).toBeInTheDocument();
  });

  it("stays paused after the help if it was paused before", async () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    const pauseButton = screen.getByTestId("pause-play-button");
    const dialog = await screen.findByTestId<HTMLDialogElement>("instructions-modal");

    fireEvent.click(pauseButton);
    fireEvent.click(screen.getByTestId("instructions-help-button"));
    fireEvent(dialog, new Event("close"));
    expect(pauseButton).toHaveAttribute("aria-label", "Resume game");
  });
});
