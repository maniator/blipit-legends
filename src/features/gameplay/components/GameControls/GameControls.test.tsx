import * as React from "react";

import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { playVictoryFanfare, speakCommentary } from "@feat/gameplay/utils/announce";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue, makeState } from "@test/testHelpers";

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
  canAnnounce: vi.fn().mockReturnValue(true),
  setSpeechRate: vi.fn(),
  playVictoryFanfare: vi.fn(),
  speakCommentary: vi.fn(),
  play7thInningStretch: vi.fn(),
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

  it("holds Fast walk-off speech and victory music for the corresponding frame", () => {
    localStorage.setItem("broadcastSpeed", "2200");
    const pacer = new BroadcastPacer();
    pacer.setReady(true);
    let dispatch: ContextValue["dispatch"];
    const Controls = () => {
      dispatch = useGameContext().dispatch;
      return <GameControls gameStarted fieldViewMode="broadcast" broadcastPacing={pacer} />;
    };
    render(
      <GameProviderWrapper typedCommentary>
        <Controls />
      </GameProviderWrapper>,
    );
    act(() =>
      dispatch({
        type: "restore_game",
        payload: makeState({
          gameInstanceId: "fast",
          inning: 9,
          atBat: 1,
          score: [2, 2],
          inningRuns: [[2], [2]],
          baseLayout: [1, 1, 1],
          baseRunnerIds: ["first", "second", "third"],
        }),
      }),
    );
    pacer.begin("fast:1", 0, vi.fn());
    act(() => dispatch({ type: "intentional_walk" }));
    expect(playVictoryFanfare).not.toHaveBeenCalled();
    expect(speakCommentary).not.toHaveBeenCalled();
    pacer.reveal("fast:1");
    expect(playVictoryFanfare).toHaveBeenCalledTimes(1);
    expect(speakCommentary).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ delayMs: 0 }),
    );
  });

  it("advances one paused command only once the field has settled", () => {
    const pacer = new BroadcastPacer();
    const dispatch = vi.fn();
    renderWithContext(
      <GameControls gameStarted fieldViewMode="broadcast" broadcastPacing={pacer} />,
      makeContextValue({ gameOver: false, dispatch }),
    );
    expect(screen.queryByTestId("next-pitch")).toBeNull();
    fireEvent.click(screen.getByTestId("pause-play-button"));
    const step = screen.getByRole("button", { name: "Next pitch" });
    expect(step).toBeDisabled();
    act(() => pacer.setReady(true));
    expect(step).toBeEnabled();
    act(() => pacer.setPresenting(true));
    expect(step).toBeDisabled();
    act(() => pacer.setPresenting(false));
    dispatch.mockClear();
    fireEvent.click(step);
    expect(dispatch).toHaveBeenCalled();
    expect(screen.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");
    act(() => pacer.setReady(false));
    expect(step).toBeDisabled();
  });

  it("opens the dugout from a fullscreen prompt and returns to the same selected hitter", async () => {
    localStorage.setItem("managerMode", "true");
    const host = document.createElement("div");
    const transport = document.createElement("div");
    document.body.append(host, transport);
    const game = makeContextValue({
      pendingDecision: {
        kind: "pinch_hitter",
        teamIdx: 0,
        lineupIdx: 2,
        candidates: [
          { id: "lee", name: "Lee", contactMod: 10, powerMod: 0 },
          { id: "patel", name: "Patel", contactMod: 0, powerMod: 10 },
        ],
      },
    });
    try {
      renderWithContext(
        <GameControls
          gameStarted
          fieldViewMode="broadcast"
          managerHost={host}
          fullscreenControls={transport}
        />,
        game,
      );
      await act(() => vi.dynamicImportSettled());
      const choice = screen.getByTestId("pinch-hitter-select");
      fireEvent.change(choice, { target: { value: "patel" } });
      fireEvent.click(screen.getByTestId("pause-play-button"));
      const manage = screen.getByRole("button", { name: "Manage" });
      expect(host).toContainElement(manage);
      expect(manage).toHaveAttribute("aria-expanded", "false");
      fireEvent.click(manage);
      const back = screen.getByRole("button", { name: "Back to decision" });
      expect(back).toHaveFocus();
      expect(back).toHaveAttribute("aria-expanded", "true");
      expect(host).toContainElement(screen.getByRole("button", { name: "Substitution" }));
      expect(screen.queryByTestId("next-pitch")).toBeNull();
      fireEvent.click(back);
      expect(screen.getByTestId("manager-decision-panel")).toHaveFocus();
      expect(screen.getByTestId("pinch-hitter-select")).toHaveValue("patel");
      expect(screen.getByTestId("pause-play-button")).toHaveAccessibleName("Resume game");
      expect(screen.queryByTestId("next-pitch")).toBeNull();
      expect(game.dispatch).not.toHaveBeenCalled();
    } finally {
      host.remove();
      transport.remove();
    }
  });

  it("does NOT show Batter Up button (removed in favor of Play ball dialog)", () => {
    renderWithContext(<GameControls />, makeContextValue({ gameOver: false }));
    expect(screen.queryByRole("button", { name: /batter up/i })).not.toBeInTheDocument();
  });

  it("holds the prompt while the inline substitution form is open", async () => {
    localStorage.setItem("managerMode", "true");
    const game = makeContextValue({ pendingDecision: { kind: "bunt" } });
    renderWithContext(<GameControls gameStarted />, game);
    await act(() => vi.dynamicImportSettled());
    expect(screen.getByTestId("manager-decision-panel")).toHaveFocus();
    fireEvent.click(screen.getByRole("button", { name: "Substitution" }));
    expect(screen.queryByTestId("manager-decision-panel")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Close substitution panel" }));
    expect(screen.getByTestId("manager-decision-panel")).toHaveFocus();
    expect(game.dispatch).not.toHaveBeenCalled();
  });

  it("shows Manager Mode checkbox when gameStarted=true", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue());
    expect(screen.getByRole("checkbox", { name: /manager mode/i })).toBeInTheDocument();
  });

  it("does NOT show Manager Mode checkbox when gameStarted=false", () => {
    renderWithContext(<GameControls gameStarted={false} />);
    expect(screen.queryByRole("checkbox", { name: /manager mode/i })).not.toBeInTheDocument();
  });

  it("keeps a spectator out of decisions even when another game manages a team", () => {
    localStorage.setItem("managerMode", "true");
    renderWithContext(
      <GameControls gameStarted managerModeAllowed={false} />,
      makeContextValue({ pendingDecision: { kind: "defensive_shift" } }),
    );
    expect(screen.queryByTestId("manager-decision-panel")).not.toBeInTheDocument();
    expect(screen.queryByTestId("manager-mode-toggle")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("pause-play-button"));
    expect(screen.getByTestId("next-pitch")).toBeEnabled();
  });

  it("keeps a pending choice with its side while other tabs change preferences", async () => {
    localStorage.setItem("managerMode", "true");
    localStorage.setItem("managedTeam", "0");
    localStorage.setItem("strategy", '"power"');
    renderWithContext(
      <GameControls gameStarted />,
      makeContextValue({ pendingDecision: { kind: "count02" } }),
    );
    await screen.findByTestId("manager-decision-panel");
    const team = screen.getByLabelText("Team");
    expect(team).toBeDisabled();
    expect(team).toHaveValue("0");
    act(() => {
      for (const [key, value] of [
        ["managerMode", "false"],
        ["managedTeam", "1"],
        ["strategy", '"balanced"'],
      ]) {
        localStorage.setItem(key, value);
        window.dispatchEvent(new StorageEvent("storage", { key, newValue: value }));
      }
    });
    expect(screen.getByTestId("manager-mode-toggle")).toBeChecked();
    expect(screen.getByLabelText("Strategy")).toHaveValue("power");
    expect(team).toHaveValue("0");
    expect(screen.getByTestId("manager-decision-panel")).toBeVisible();
  });

  it("does NOT show Manager Mode checkbox when managerModeAllowed=false", () => {
    renderWithContext(<GameControls gameStarted managerModeAllowed={false} />);
    expect(screen.queryByRole("checkbox", { name: /manager mode/i })).not.toBeInTheDocument();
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

  it("renders team and strategy selectors in manager mode", () => {
    localStorage.setItem("managerMode", "true");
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

  it("defaults 3D to Realistic Broadcast and persists its speed independently of Classic", () => {
    localStorage.setItem("speed", "150");
    const context = makeContextValue();
    const controls = (mode: "classic" | "broadcast") => (
      <GameContext.Provider value={context}>
        <GameControls fieldViewMode={mode} />
      </GameContext.Provider>
    );
    const { rerender, unmount } = render(controls("classic"));
    expect(screen.getByTestId("speed-slider")).toHaveValue("2");
    expect(screen.getByText("Fast", { exact: true })).toBeVisible();
    rerender(controls("broadcast"));
    expect(screen.getByTestId("speed-slider")).toHaveValue("1");
    // The help dialog also describes the Realistic Broadcast setting.
    expect(screen.getByTestId("speed-slider").closest("label")).toHaveTextContent(
      "Realistic Broadcast",
    );
    fireEvent.change(screen.getByTestId("speed-slider"), { target: { value: "0" } });
    expect(screen.getByTestId("speed-slider").closest("label")).toHaveTextContent("Slow");
    expect(localStorage.getItem("broadcastSpeed")).toBe("9000");
    expect(localStorage.getItem("speed")).toBe("150");
    rerender(controls("classic"));
    expect(screen.getByTestId("speed-slider")).toHaveValue("2");
    rerender(controls("broadcast"));
    expect(screen.getByTestId("speed-slider")).toHaveValue("0");
    unmount();
    render(controls("broadcast"));
    expect(screen.getByTestId("speed-slider")).toHaveValue("0");
    expect(screen.getByTestId("speed-slider").closest("label")).toHaveTextContent("Slow");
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

  it("shows pause/play button when gameStarted=true and game not over", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    expect(screen.getByTestId("pause-play-button")).toBeInTheDocument();
    expect(screen.getByTestId("pause-play-button")).toHaveAttribute("aria-label", "Pause game");
  });

  it.each([false, true])(
    "restores paused=%s after rotating out of mobile Decision Tuning",
    async (paused) => {
      let mobile = true;
      const media = vi
        .spyOn(window, "matchMedia")
        .mockImplementation(() => ({ matches: mobile }) as MediaQueryList);
      try {
        await act(async () => {
          renderWithContext(<GameControls gameStarted />);
        });
        const transport = screen.getByTestId("pause-play-button");
        if (paused) fireEvent.click(transport);
        fireEvent.click(screen.getByTestId("manager-decision-tuning-toggle"));
        expect(transport).toHaveAccessibleName("Resume game");
        mobile = false;
        fireEvent.click(screen.getByTestId("manager-decision-tuning-close"));
        expect(transport).toHaveAccessibleName(paused ? "Resume game" : "Pause game");
      } finally {
        media.mockRestore();
      }
    },
  );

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
    expect(btn).toHaveTextContent("▶");
  });

  it("pause button shows Pause label when game is playing", () => {
    renderWithContext(<GameControls gameStarted />, makeContextValue({ gameOver: false }));
    // Fresh render starts unpaused
    const btn = screen.getByTestId("pause-play-button");
    expect(btn).toHaveAttribute("aria-label", "Pause game");
    expect(btn).toHaveTextContent("⏸");
  });
});
