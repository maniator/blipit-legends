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

/** Wraps the component with a minimal GameContext (the strategy picker and substitutions read it). */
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
    renderWithContext(<ManagerModeControls {...defaultProps} />);
    expect(screen.getByRole("checkbox")).toBeTruthy();
    expect(screen.getByText(/manager mode/i)).toBeTruthy();
  });

  it("does not show team/strategy selects when managerMode is false", () => {
    renderWithContext(<ManagerModeControls {...defaultProps} managerMode={false} />);
    expect(screen.queryByRole("combobox")).toBeNull();
  });

  it("shows the team and strategy pickers when managerMode is true", () => {
    renderWithContext(<ManagerModeControls {...defaultProps} managerMode={true} />);
    expect(screen.getByRole("combobox", { name: "Team" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Strategy: Balanced/ })).toBeTruthy();
  });

  it("renders team names in the team selector", () => {
    renderWithContext(<ManagerModeControls {...defaultProps} managerMode={true} />);
    expect(screen.getByText("Yankees")).toBeTruthy();
    expect(screen.getByText("Red Sox")).toBeTruthy();
  });

  it("offers all 5 strategies", async () => {
    const onStrategyChange = vi.fn();
    renderWithContext(
      <ManagerModeControls
        {...defaultProps}
        managerMode={true}
        onStrategyChange={onStrategyChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: /Strategy: Balanced/ }));
    for (const name of ["Balanced", "Aggressive", "Patient", "Contact", "Power"])
      expect(screen.getByRole("button", { name: new RegExp(`^${name}`) })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /^Power/ }));
    expect(onStrategyChange).toHaveBeenCalledWith("power");
  });

  it("calls onManagerModeChange when checkbox toggled", async () => {
    const onChange = vi.fn();
    renderWithContext(<ManagerModeControls {...defaultProps} onManagerModeChange={onChange} />);
    await userEvent.click(screen.getByRole("checkbox"));
    expect(onChange).toHaveBeenCalledOnce();
  });

  it("shows the badge as on when notifPermission is granted", () => {
    renderWithContext(
      <ManagerModeControls {...defaultProps} managerMode={true} notifPermission="granted" />,
    );
    expect(screen.getByTestId("notif-permission-badge")).toHaveTextContent("Notifications on");
  });

  it("shows blocked badge when notifPermission is denied", () => {
    renderWithContext(
      <ManagerModeControls {...defaultProps} managerMode={true} notifPermission="denied" />,
    );
    expect(screen.getByText(/blocked/i)).toBeTruthy();
  });

  it("shows click-to-enable badge when notifPermission is default", () => {
    renderWithContext(
      <ManagerModeControls {...defaultProps} managerMode={true} notifPermission="default" />,
    );
    expect(screen.getByText(/click to enable/i)).toBeTruthy();
  });

  it("calls onRequestNotifPermission when click-to-enable badge is clicked", async () => {
    const onRequest = vi.fn();
    renderWithContext(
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
    renderWithContext(
      <ManagerModeControls {...defaultProps} managerMode={true} notifPermission="unavailable" />,
    );
    expect(screen.queryByText("on")).toBeNull();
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

  it("does not let you switch teams when the team is locked", () => {
    renderWithContext(<ManagerModeControls {...defaultProps} managerMode={true} teamLocked />);
    expect(screen.queryByRole("combobox")).toBeNull();
    expect(screen.getByTestId("managed-team-name")).toHaveTextContent("Yankees");
  });
});
