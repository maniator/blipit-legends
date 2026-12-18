import * as React from "react";

import { GameContext } from "@feat/gameplay/context/index";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

vi.mock("@shared/hooks/useTeamWithRoster", () => ({
  useTeamWithRoster: vi.fn().mockReturnValue(null),
}));

import ManagerModeControls from "./ManagerModeControls";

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

const noop = () => {};

/** Wraps the component with a minimal GameContext (needed for SubstitutionButton). */
const renderWithContext = (ui: React.ReactElement) =>
  render(<GameContext.Provider value={makeContextValue()}>{ui}</GameContext.Provider>);

describe("ManagerModeControls", () => {
  const defaultProps = {
    managerMode: false,
    strategy: "balanced" as const,
    managedTeam: 0 as const,
    teams: ["Yankees", "Red Sox"],
    notifPermission: "granted" as NotificationPermission,
    onManagerModeChange: noop,
    onStrategyChange: noop,
    onManagedTeamChange: noop,
    onRequestNotifPermission: noop,
  };

  it("renders Manager Mode checkbox", () => {
    render(<ManagerModeControls {...defaultProps} />);
    expect(screen.getByRole("checkbox")).toBeTruthy();
    expect(screen.getByText(/manager mode/i)).toBeTruthy();
  });

  it("does not show team/strategy selects when managerMode is false", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={false} />);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("shows team and strategy selects when managerMode is true", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} />);
    expect(screen.getAllByRole("combobox").length).toBe(2);
  });

  it("renders team names in the team selector", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} />);
    expect(screen.getByText("Yankees")).toBeTruthy();
    expect(screen.getByText("Red Sox")).toBeTruthy();
  });

  it("renders all 5 strategy options", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} />);
    ["balanced", "aggressive", "patient", "contact", "power"].forEach((s) =>
      expect(screen.getByText(new RegExp(s, "i"))).toBeTruthy(),
    );
  });

  it("calls onManagerModeChange when checkbox toggled", async () => {
    const onChange = vi.fn();
    render(<ManagerModeControls {...defaultProps} onManagerModeChange={onChange} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("shows 🔔 on badge when notifPermission is granted", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} notifPermission="granted" />);
    expect(screen.getByText(/🔔 on/)).toBeTruthy();
  });

  it("shows blocked badge when notifPermission is denied", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} notifPermission="denied" />);
    expect(screen.getByText(/blocked/i)).toBeTruthy();
  });

  it("shows click-to-enable badge when notifPermission is default", () => {
    render(<ManagerModeControls {...defaultProps} managerMode={true} notifPermission="default" />);
    expect(screen.getByText(/click to enable/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enable decision notifications" })).toBeVisible();
  });

  it("calls onRequestNotifPermission when click-to-enable badge is clicked", async () => {
    const onRequest = vi.fn();
    render(
      <ManagerModeControls
        {...defaultProps}
        managerMode={true}
        notifPermission="default"
        onRequestNotifPermission={onRequest}
      />,
    );
    await userEvent.click(screen.getByText(/click to enable/i));
    expect(onRequest).toHaveBeenCalledOnce();
  });

  it("does not show notification badge when notifPermission is unavailable", () => {
    render(
      <ManagerModeControls {...defaultProps} managerMode={true} notifPermission="unavailable" />,
    );
    expect(screen.queryByText(/🔔 on/)).toBeNull();
    expect(screen.queryByText(/blocked/)).toBeNull();
    expect(screen.queryByText(/click to enable/)).toBeNull();
  });

  it("shows substitution button when managerMode is true, gameStarted is true, and gameOver is false", () => {
    renderWithContext(
      <ManagerModeControls
        {...defaultProps}
        managerMode={true}
        gameStarted={true}
        gameOver={false}
      />,
    );
    expect(screen.getByRole("button", { name: /substitution/i })).toBeTruthy();
  });

  it("marks runners only for the team at bat and only on occupied bases", async () => {
    const game = (atBat: 0 | 1) => (
      <GameContext.Provider
        value={makeContextValue({
          atBat,
          baseLayout: [1, 0, 0],
          baseRunnerIds: ["p1", "p2", null],
          lineupOrder: [["p1", "p2"], []],
          lineupPositions: [["SS", "CF"], []],
          rosterBench: [["b1"], []],
        })}
      >
        <ManagerModeControls {...defaultProps} managerMode gameStarted />
      </GameContext.Provider>
    );
    const { rerender } = render(game(0));
    await userEvent.click(screen.getByRole("button", { name: "Substitution" }));
    expect(screen.getByRole("option", { name: "1. p1 (SS) · on 1st" })).toBeVisible();
    expect(screen.getByRole("option", { name: "2. p2 (CF)" })).toBeVisible();
    rerender(game(1));
    expect(screen.getByRole("option", { name: "1. p1 (SS)" })).toBeVisible();
    expect(screen.queryByText(/Pinch runner/)).not.toBeInTheDocument();
  });

  it("passes the active strategy when replacing a runner with a steal pending", async () => {
    const game = makeContextValue({
      atBat: 0,
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["runner", null, null],
      lineupOrder: [["runner", "hitter"], []],
      rosterBench: [["fast"], []],
      pendingDecision: { kind: "steal", base: 0, successPct: 91 },
    });
    render(
      <GameContext.Provider value={game}>
        <ManagerModeControls {...defaultProps} managerMode gameStarted strategy="aggressive" />
      </GameContext.Provider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Substitution" }));
    await userEvent.click(screen.getByRole("button", { name: "Sub In" }));
    expect(game.dispatch).toHaveBeenCalledWith({
      type: "make_substitution",
      payload: {
        teamIdx: 0,
        kind: "batter",
        lineupIdx: 0,
        benchPlayerId: "fast",
        strategy: "aggressive",
      },
    });
  });

  it("hides substitution button when gameStarted is false", () => {
    renderWithContext(
      <ManagerModeControls
        {...defaultProps}
        managerMode={true}
        gameStarted={false}
        gameOver={false}
      />,
    );
    expect(screen.queryByRole("button", { name: /substitution/i })).toBeNull();
  });

  it("hides substitution button when gameOver is true", () => {
    renderWithContext(
      <ManagerModeControls
        {...defaultProps}
        managerMode={true}
        gameStarted={true}
        gameOver={true}
      />,
    );
    expect(screen.queryByRole("button", { name: /substitution/i })).toBeNull();
  });

  it("hides substitution button when managerMode is false", () => {
    renderWithContext(
      <ManagerModeControls
        {...defaultProps}
        managerMode={false}
        gameStarted={true}
        gameOver={false}
      />,
    );
    expect(screen.queryByRole("button", { name: /substitution/i })).toBeNull();
  });
});
