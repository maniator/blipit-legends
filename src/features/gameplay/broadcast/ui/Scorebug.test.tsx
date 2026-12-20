import type { BroadcastPlayer, BroadcastSnapshot } from "@feat/gameplay/broadcast/model/types";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import Scorebug from "./Scorebug";

function player(
  role: BroadcastPlayer["role"],
  team: 0 | 1,
  name: string,
  base?: number,
): BroadcastPlayer {
  return {
    id: "internal-" + name,
    name,
    number: 7,
    team,
    color: team === 0 ? "#244469" : "#803938",
    role,
    position: [0, 0, 0],
    heading: 0,
    handedness: "R",
    base,
  };
}

function snapshot(overrides: Partial<BroadcastSnapshot> = {}): BroadcastSnapshot {
  return {
    teams: ["custom:away-not-for-display", "custom:home-not-for-display"],
    teamLabels: ["North City Owls", "Sunset Coyotes"],
    pitchKey: 67,
    inning: 5,
    atBat: 0,
    outs: 1,
    strikes: 2,
    balls: 3,
    score: [4, 7],
    gameOver: false,
    defensiveShift: false,
    players: [
      player("pitcher", 1, "Mina Jones"),
      player("batter", 0, "Rowan Garcia"),
      player("runner", 0, "Hannah Moreno", 1),
      { ...player("runner", 0, "internal-unknown-3", 3), anonymousRunner: true },
    ],
    ...overrides,
  };
}

describe("Scorebug", () => {
  it("announces singular runs and pitch counts without changing the compact display", () => {
    render(<Scorebug snapshot={snapshot({ score: [1, 0], balls: 1, strikes: 1 })} />);
    expect(screen.getByLabelText("Away: North City Owls, 1 run")).toHaveTextContent("1");
    expect(screen.getByLabelText("Home: Sunset Coyotes, 0 runs")).toHaveTextContent("0");
    expect(screen.getByLabelText("1 ball, 1 strike")).toHaveTextContent("B 1 · S 1");
  });

  it("exposes the supplied live inning, score, count, matchup and occupied bases", () => {
    render(<Scorebug snapshot={snapshot()} pitcherPitchCount={48} />);
    const panel = screen.getByRole("region", { name: "Broadcast scoreboard" });
    expect(panel).toBeVisible();
    expect(within(panel).getByLabelText("Away: North City Owls, 4 runs")).toHaveTextContent("4");
    expect(within(panel).getByLabelText("Home: Sunset Coyotes, 7 runs")).toHaveTextContent("7");
    expect(within(panel).getByLabelText("Top of inning 5")).toHaveTextContent("TOP 5");
    expect(within(panel).getByLabelText("3 balls, 2 strikes")).toHaveTextContent("B 3 · S 2");
    expect(within(panel).getByText("1 OUT")).toBeVisible();
    const diamond = within(panel).getByRole("list", { name: "Base occupancy" });
    expect(within(diamond).getByLabelText("First base: Hannah Moreno")).toBeVisible();
    expect(within(diamond).getByLabelText("Second base: empty")).toBeVisible();
    expect(within(diamond).getByLabelText("Third base: Unknown runner")).toBeVisible();
    const info = within(panel).getByRole("button", { name: "Scoreboard details" });
    expect(info).toHaveAttribute("aria-expanded", "false");
    expect(panel.querySelectorAll("button, input, [tabindex]")).toHaveLength(1);
    fireEvent.click(info);
    expect(info).toHaveAttribute("aria-expanded", "true");
    const runners = within(panel).getByRole("list", { name: "Baserunners" });
    expect(within(runners).getByText("Hannah Moreno")).toBeVisible();
    expect(within(runners).getByText("Unknown runner")).toBeVisible();
    expect(within(panel).getByLabelText("Pitcher: Mina Jones, 48 pitches")).toBeVisible();
    expect(within(panel).getByLabelText("Batter: Rowan Garcia")).toBeVisible();
    expect(panel).not.toHaveTextContent("custom:");
    expect(panel).not.toHaveTextContent("internal-unknown-3");
    fireEvent.keyDown(runners, { key: "Escape" });
    expect(info).toHaveFocus();
    expect(info).toHaveAttribute("aria-expanded", "false");
    expect(within(panel).queryByRole("list", { name: "Baserunners" })).not.toBeInTheDocument();
  });

  it("updates only on the snapshot and graphic supplied by playback, including final scores", () => {
    const prior = snapshot();
    const after = snapshot({
      atBat: 1,
      score: [5, 7],
      balls: 0,
      strikes: 0,
      outs: 0,
      players: [player("pitcher", 0, "Eli Wilson"), player("batter", 1, "Kim Lane")],
    });
    const { rerender } = render(
      <Scorebug
        snapshot={prior}
        graphic={{
          kind: "matchup",
          label: "At bat",
          title: "Rowan Garcia",
          detail: "1 for 2",
          summary: "1 double · 1 K",
          team: 0,
        }}
        pitcherPitchCount={0}
      />,
    );
    expect(screen.getByLabelText("Pitcher: Mina Jones, 0 pitches")).toBeVisible();
    expect(screen.getByRole("group", { name: "Contextual broadcast graphic" })).toHaveTextContent(
      "1 for 2 · 1 double · 1 K",
    );
    expect(screen.queryByText("RBI single")).not.toBeInTheDocument();
    rerender(
      <Scorebug
        snapshot={after}
        graphic={{
          kind: "play",
          label: "Result",
          title: "RBI single",
          detail: "Rowan Garcia",
          team: 0,
        }}
        pitcherPitchCount={12}
      />,
    );
    expect(screen.getByLabelText("Bottom of inning 5")).toHaveTextContent("BOT 5");
    expect(screen.getByLabelText("Away: North City Owls, 5 runs")).toBeVisible();
    expect(screen.getByLabelText("Pitcher: Eli Wilson, 12 pitches")).toBeVisible();
    expect(screen.getByText("RBI single")).toBeVisible();
    expect(screen.queryByText("Hannah Moreno")).not.toBeInTheDocument();
    rerender(<Scorebug snapshot={{ ...after, gameOver: true }} />);
    expect(screen.getByText("FINAL")).toBeVisible();
    expect(screen.queryByRole("group", { name: "Current matchup" })).not.toBeInTheDocument();
    expect(screen.queryByText("RBI single")).not.toBeInTheDocument();
  });

  it("uses the singular pitch count in visible and accessible labels", () => {
    render(<Scorebug snapshot={snapshot()} pitcherPitchCount={1} />);
    expect(screen.getByText("1 pitch")).toBeVisible();
    expect(screen.getByLabelText("Pitcher: Mina Jones, 1 pitch")).toBeVisible();
  });

  it("exposes every full identity and the selected graphic when the bases are loaded", () => {
    const name = "Long Name for a Custom International Baseball Club";
    const withThree = snapshot({
      players: [...snapshot().players, player("runner", 0, "Alexander Randolph Jr.", 2)],
      teamLabels: [name, "Sunset Coyotes"],
      teamAbbreviations: ["LNC", "SUN"],
    });
    const { rerender } = render(
      <Scorebug
        snapshot={withThree}
        graphic={{
          kind: "play",
          label: "In play",
          title: "Double",
          detail: "Alexander Randolph Jr. · Slider",
          summary: "1 R · 1 H",
          team: 0,
        }}
      />,
    );
    expect(screen.getByText("LNC")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Scoreboard details" }));
    const details = within(screen.getByRole("region", { name: "Scoreboard details" }));
    expect(details.getByText(name)).toBeVisible();
    expect(details.getByText("Mina Jones")).toBeVisible();
    expect(details.getByText("Rowan Garcia")).toBeVisible();
    expect(details.getByText(/Alexander Randolph Jr. · Slider/)).toBeVisible();
    expect(details.getByText("1 R · 1 H")).toBeVisible();
    const list = screen.getByRole("list", { name: "Baserunners" });
    expect(within(list).getByLabelText("First base: Hannah Moreno")).toHaveTextContent("Moreno");
    expect(within(list).getByLabelText("Second base: Alexander Randolph Jr.")).toHaveTextContent(
      "Randolph",
    );
    expect(within(list).getByLabelText("Third base: Unknown runner")).toHaveTextContent("Unknown");
    expect(within(list).getByTitle("Alexander Randolph Jr.")).toBeInTheDocument();
    rerender(<Scorebug snapshot={snapshot({ gameOver: true })} />);
    expect(screen.queryByRole("list", { name: "Baserunners" })).not.toBeInTheDocument();
    expect(screen.queryByText(/Alexander Randolph/)).not.toBeInTheDocument();
  });

  it("retains full accessible names for narrow layouts and absent pitcher count", () => {
    const longName = "Long Name for a Custom International Baseball Club";
    render(
      <div style={{ width: "320px", position: "relative" }}>
        <Scorebug
          snapshot={snapshot({ teamLabels: [longName, "ct_unresolved-team"], players: [] })}
        />
      </div>,
    );
    expect(screen.getByLabelText("Away: " + longName + ", 4 runs")).toBeVisible();
    expect(screen.getByTitle(longName)).toHaveTextContent(longName);
    expect(screen.getByLabelText("Home: Home team, 7 runs")).toBeVisible();
    expect(screen.getByLabelText("Pitcher: Not available")).toBeVisible();
    expect(screen.getByLabelText("Batter: Not available")).toBeVisible();
    expect(screen.queryByRole("list", { name: "Baserunners" })).not.toBeInTheDocument();
    expect(screen.queryByText(/pitches/)).not.toBeInTheDocument();
  });
});
