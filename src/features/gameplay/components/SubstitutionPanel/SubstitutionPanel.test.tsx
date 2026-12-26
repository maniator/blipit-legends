import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import SubstitutionPanel from "./index";

const defaultProps = {
  teamName: "Away",
  lineupOrder: ["p1", "p2", "p3"],
  rosterBench: ["b1", "b2"],
  rosterPitchers: ["sp1", "rp1"],
  activePitcherIdx: 0,
  playerOverrides: {
    p1: { nickname: "Alpha" },
    p2: { nickname: "Beta" },
    p3: { nickname: "Gamma" },
    b1: { nickname: "Bench A" },
    b2: { nickname: "Bench B" },
    sp1: { nickname: "Starter" },
    rp1: { nickname: "Reliever" },
  },
  onSubstitute: vi.fn(),
  onClose: vi.fn(),
};

describe("SubstitutionPanel", () => {
  it.each([
    [{ condition: 1 }, "Reliever, fresh"],
    [{ condition: 1, startsSoon: true }, "Reliever, fresh, starts soon"],
    [{ condition: 0.4 }, "Reliever, tired"],
    [{ condition: 0.2 }, "Reliever, spent"],
    [{}, "Reliever"],
  ])("says how rested a reliever is before a league game (%o)", (rest, label) => {
    const rp1 = { nickname: "Reliever", ...rest };
    const playerOverrides = { ...defaultProps.playerOverrides, rp1 };
    render(<SubstitutionPanel {...defaultProps} playerOverrides={playerOverrides} />);
    expect(screen.getByRole("option", { name: label })).toBeInTheDocument();
  });

  it("renders the panel with team name in the title", () => {
    render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.getByTestId("substitution-panel")).toBeInTheDocument();
    expect(screen.getByText(/Away Substitutions/)).toBeInTheDocument();
  });

  it("shows Batter Substitution and Pitching Change section headings", () => {
    render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.getByText("Batter Substitution")).toBeInTheDocument();
    expect(screen.getByText("Pitching Change")).toBeInTheDocument();
  });

  it("shows fatigue label when pitcherBattersFaced is provided", () => {
    render(<SubstitutionPanel {...defaultProps} pitcherBattersFaced={12} />);
    expect(screen.getByTestId("fatigue-label")).toBeInTheDocument();
    expect(screen.getByTestId("fatigue-label").textContent).toMatch(/12 BF/);
  });

  it.each([
    [11, /11 BF$/],
    [12, /12 BF ~$/],
    [17, /17 BF ~$/],
    [18, /18 BF tired$/],
  ])("marks a pitcher who has faced %i batters", (pitcherBattersFaced, label) => {
    render(<SubstitutionPanel {...defaultProps} pitcherBattersFaced={pitcherBattersFaced} />);
    expect(screen.getByTestId("fatigue-label")).toHaveTextContent(label);
  });

  it("calls onClose when close button is clicked", async () => {
    const onClose = vi.fn();
    render(<SubstitutionPanel {...defaultProps} onClose={onClose} />);
    await userEvent.click(screen.getByRole("button", { name: /close substitution panel/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("shows all bench player names in the bench select", () => {
    render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.getByRole("option", { name: "Bench A" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Bench B" })).toBeInTheDocument();
  });

  it("shows lineup player names in the lineup select", () => {
    render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.getByRole("option", { name: /Alpha/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Beta/ })).toBeInTheDocument();
  });

  it("calls onSubstitute with batter payload when Sub In is clicked", async () => {
    const onSubstitute = vi.fn();
    render(<SubstitutionPanel {...defaultProps} onSubstitute={onSubstitute} />);
    await userEvent.click(screen.getByRole("button", { name: /Sub In/i }));
    expect(onSubstitute).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "batter", benchPlayerId: "b1" }),
    );
  });

  it("calls onSubstitute with pitcher payload when Change Pitcher is clicked", async () => {
    const onSubstitute = vi.fn();
    render(<SubstitutionPanel {...defaultProps} onSubstitute={onSubstitute} />);
    await userEvent.click(screen.getByRole("button", { name: /Change Pitcher/i }));
    expect(onSubstitute).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "pitcher", pitcherIdx: 1 }),
    );
  });

  it("shows 'No bench players available' when rosterBench is empty", () => {
    render(<SubstitutionPanel {...defaultProps} rosterBench={[]} />);
    expect(screen.getByText(/No bench players available/)).toBeInTheDocument();
  });

  it("shows all bench players even when their position matches another active lineup slot", () => {
    // Any bench player can substitute for any lineup slot; position is shown for context only.
    render(
      <SubstitutionPanel
        {...defaultProps}
        playerOverrides={{
          p1: { nickname: "Alpha", position: "C" },
          p2: { nickname: "Beta", position: "LF" },
          p3: { nickname: "Gamma", position: "RF" },
          b1: { nickname: "Bench A", position: "LF" }, // same position as p2 — still shown
          b2: { nickname: "Bench B", position: "C" }, // same position as p1 — still shown
          sp1: { nickname: "Starter" },
          rp1: { nickname: "Reliever" },
        }}
      />,
    );
    expect(screen.getByRole("option", { name: /Bench A \(LF\)/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Bench B \(C\)/ })).toBeInTheDocument();
  });

  it("shows 'No pitchers on roster' when rosterPitchers is empty", () => {
    render(<SubstitutionPanel {...defaultProps} rosterPitchers={[]} />);
    expect(screen.getByText(/No pitchers on roster/)).toBeInTheDocument();
  });

  it("shows 'No eligible relievers available' when only one pitcher exists", () => {
    render(<SubstitutionPanel {...defaultProps} rosterPitchers={["sp1"]} activePitcherIdx={0} />);
    expect(screen.getByText(/No eligible relievers available/)).toBeInTheDocument();
  });

  it("uses shortened player ID when no override nickname is present", () => {
    render(
      <SubstitutionPanel
        {...defaultProps}
        playerOverrides={{}}
        lineupOrder={["player_id_1234"]}
        rosterBench={["bench_id_5678"]}
        rosterPitchers={["pitcher_id_9"]}
      />,
    );
    expect(screen.getByRole("option", { name: /player_i/ })).toBeInTheDocument();
  });

  it("shows current pitcher name in the pitching section", () => {
    render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.getByText(/Current: Starter/)).toBeInTheDocument();
  });

  it("shows position in parentheses when playerOverrides includes position", () => {
    render(
      <SubstitutionPanel
        {...defaultProps}
        playerOverrides={{
          ...defaultProps.playerOverrides,
          p1: { nickname: "Alpha", position: "C" },
          b1: { nickname: "Bench A", position: "LF" },
        }}
      />,
    );
    expect(screen.getByRole("option", { name: /Alpha \(C\)/ })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: /Bench A \(LF\)/ })).toBeInTheDocument();
  });

  it("offers a pinch runner only while one of the team's own players is on base", () => {
    const { rerender } = render(<SubstitutionPanel {...defaultProps} />);
    expect(screen.queryByText("Pinch Runner")).not.toBeInTheDocument();
    rerender(<SubstitutionPanel {...defaultProps} runnerIds={[null, "unknown", null]} />);
    expect(screen.queryByText("Pinch Runner")).not.toBeInTheDocument();
    rerender(<SubstitutionPanel {...defaultProps} runnerIds={["p2", null, null]} />);
    expect(screen.getByText("Pinch Runner")).toBeInTheDocument();
  });

  it("starts with the lead runner and sends the chosen player in for the chosen runner", async () => {
    const onSubstitute = vi.fn();
    const none: string[] = [];
    render(
      <SubstitutionPanel
        {...defaultProps}
        playerOverrides={{
          ...defaultProps.playerOverrides,
          b2: { nickname: "Fast", speedMod: 20 },
        }}
        runnerIds={["p2", null, "p3"]}
        substitutedOut={none}
        onSubstitute={onSubstitute}
      />,
    );
    const runner = screen.getByLabelText("Runner to replace");
    expect(runner).toHaveValue("p3");
    await userEvent.selectOptions(runner, "1st: Beta, speed 0");
    await userEvent.selectOptions(screen.getByLabelText("Bench player to run"), "Fast, speed +20");
    await userEvent.click(screen.getByRole("button", { name: "Send In to Run" }));
    expect(onSubstitute).toHaveBeenCalledWith({
      kind: "batter",
      lineupIdx: 1,
      benchPlayerId: "b2",
      runnerId: "p2",
    });
    // Choosing a runner leaves the choice of hitter alone.
    expect(screen.getByLabelText("Bench player to bring in")).toHaveValue("b1");
  });

  it("never moves on to another runner by itself when the chosen one leaves the bases", async () => {
    const onSubstitute = vi.fn();
    const props = { ...defaultProps, onSubstitute };
    const { rerender } = render(<SubstitutionPanel {...props} runnerIds={["p2", null, "p3"]} />);
    rerender(<SubstitutionPanel {...props} runnerIds={["p2", null, null]} />);
    const send = screen.getByRole("button", { name: "Send In to Run" });
    expect(send).toBeDisabled();
    const runner = screen.getByLabelText("Runner to replace");
    expect(runner).toHaveDisplayValue("Choose a runner");
    await userEvent.selectOptions(runner, "p2");
    await userEvent.click(send);
    expect(onSubstitute).toHaveBeenCalledWith(expect.objectContaining({ runnerId: "p2" }));
  });

  it("starts on the fastest bench player and asks again when the chosen one is used", async () => {
    const props = {
      ...defaultProps,
      rosterBench: ["b1", "b2", "b3"],
      playerOverrides: {
        ...defaultProps.playerOverrides,
        b2: { nickname: "Fast", speedMod: 20 as const },
      },
      runnerIds: ["p2", null, null],
    };
    const { rerender } = render(<SubstitutionPanel {...props} />);
    const bench = screen.getByLabelText("Bench player to run");
    expect(bench).toHaveDisplayValue("Fast, speed +20");
    await userEvent.selectOptions(bench, "b1");
    rerender(<SubstitutionPanel {...props} rosterBench={["b2", "b3"]} />);
    expect(bench).toHaveDisplayValue("Choose a player");
    expect(screen.getByRole("button", { name: "Send In to Run" })).toBeDisabled();
  });
});
