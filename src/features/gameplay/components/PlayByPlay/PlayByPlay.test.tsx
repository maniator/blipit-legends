import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { Hit } from "@shared/constants/hitTypes";
import { reinitSeed } from "@shared/utils/rng";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import PlayByPlay from ".";

const show = (overrides: Partial<ContextValue> = {}) =>
  render(
    <GameContext.Provider value={makeContextValue(overrides)}>
      <PlayByPlay />
    </GameContext.Provider>,
  );
const everyPitch = () => fireEvent.click(screen.getByRole("button", { name: "Show every pitch" }));

describe("PlayByPlay", () => {
  beforeEach(() => localStorage.clear());

  it("shows a line for each play, the newest first, with its runs", () => {
    show({
      plays: [
        { inning: 1, half: 0, tag: "K", text: "Al Ortiz strikes out", runs: 0 },
        { inning: 1, half: 1, tag: "HR", text: "Bo Reed hits a home run", runs: 2 },
        { inning: 2, half: 0, tag: "1B", text: "Cy Lane singles", runs: 1 },
      ],
    });
    const lines = [...screen.getByTestId("play-lines").children].map((line) => line.textContent);
    expect(lines).toEqual([
      "1B▲2 Top of inning 2: Cy Lane singles+1 run",
      "HR▼1 Bottom of inning 1: Bo Reed hits a home run+2 runs",
      "K▲1 Top of inning 1: Al Ortiz strikes out",
    ]);
  });

  it("shows the hits of a save from before there were lines", () => {
    const hit = { inning: 3, half: 1, team: 1, event: Hit.Double, runs: 0 } as const;
    show({
      playLog: [
        { ...hit, batterNum: 4, playerId: "a", batterName: "Al Ortiz" },
        { ...hit, batterNum: 5, playerId: "b" },
      ],
    });
    expect(screen.getByText(/Al Ortiz doubles/)).toBeInTheDocument();
    expect(screen.getByText(/Batter 5 doubles/)).toBeInTheDocument();
  });

  it("says so when nothing has happened yet", () => {
    show();
    expect(screen.getByText("No plays yet.")).toBeInTheDocument();
    everyPitch();
    expect(screen.getByText(/no pitches since/i)).toBeInTheDocument();
  });

  it("shows every pitch when asked, and goes back", () => {
    show({ log: ["Strike one.", "Ball one."] });
    expect(screen.queryByText("Strike one.")).not.toBeInTheDocument();
    everyPitch();
    expect(screen.getByText("Strike one.")).toHaveAttribute("data-log-index", "1");
    expect(screen.getByText("Ball one.")).toHaveAttribute("data-log-index", "0");
    fireEvent.click(screen.getByRole("button", { name: "Show plays only" }));
    expect(screen.queryByText("Strike one.")).not.toBeInTheDocument();
  });

  it("shows the seed of the game under it, even when a loaded save has no plays", () => {
    reinitSeed("abc123");
    show();
    expect(screen.getByTestId("game-seed")).toHaveTextContent("Game seed: abc123");
  });

  it("shows team names instead of raw team IDs from old entries", () => {
    show({
      log: ["custom:ct_v-E1gLliCLzM manager: Defensive shift deployed."],
      teams: ["custom:ct_v-E1gLliCLzM", "custom:ct_home"],
      teamLabels: ["Visitors", "Home"],
    });
    everyPitch();
    expect(screen.getByText("Visitors manager: Defensive shift deployed.")).toBeInTheDocument();
  });
});
