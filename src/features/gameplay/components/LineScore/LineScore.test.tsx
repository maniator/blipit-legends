import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import type { PitchRecord } from "@feat/gameplay/context/pitchLocation";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import LineScore from ".";

vi.mock("@shared/hooks/useTeamWithRoster", () => ({
  useTeamWithRoster: vi.fn((teamId: string | undefined) => {
    if (teamId === "ct_linescore_away") {
      return {
        id: "ct_linescore_away",
        name: "Red Sox",
        city: "",
        abbreviation: "RSX",
        schemaVersion: 1,
        createdAt: "2024-01-01T00:00:00.000Z",
        updatedAt: "2024-01-01T00:00:00.000Z",
        roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
        metadata: { archived: false },
      };
    }
    if (teamId === "ct_linescore_home") {
      return {
        id: "ct_linescore_home",
        name: "Yankees",
        city: "",
        abbreviation: "YNK",
        schemaVersion: 1,
        createdAt: "2024-01-01T00:00:00.000Z",
        updatedAt: "2024-01-01T00:00:00.000Z",
        roster: { schemaVersion: 1, lineup: [], bench: [], pitchers: [] },
        metadata: { archived: false },
      };
    }
    return null;
  }),
}));

const renderWithContext = (ui: React.ReactElement, ctx: ContextValue = makeContextValue()) =>
  render(<GameContext.Provider value={ctx}>{ui}</GameContext.Provider>);

/** What the table shows for one team's innings, without its runs, hits and errors. */
const inningsOf = (team: 0 | 1, overrides: Partial<ContextValue>) => {
  const { container, unmount } = renderWithContext(<LineScore />, makeContextValue(overrides));
  const row = container.querySelectorAll("tbody tr")[team];
  const cells = [...row.querySelectorAll("td")].map((cell) => cell.textContent);
  unmount();
  // The first is the team, and an empty one divides innings from totals.
  return cells
    .slice(1)
    .filter((text) => text !== "")
    .slice(0, -3)
    .join(" ");
};

describe("runs by inning", () => {
  it("shows runs so far, noughts, and dashes for what is still to come", () => {
    const inningRuns: [number[], number[]] = [
      [0, 2, 1],
      [0, 3],
    ];
    const top = { inning: 4, atBat: 0 as const, inningRuns };
    expect(inningsOf(0, top)).toBe("0 2 1 0 - - - - -");
    expect(inningsOf(1, top)).toBe("0 3 0 - - - - - -");
    expect(inningsOf(1, { ...top, atBat: 1 })).toBe("0 3 0 0 - - - - -");
  });

  it("marks the ninth with an X when the home team didn't need it", () => {
    const ahead = {
      inning: 9,
      atBat: 1 as const,
      score: [1, 5] as [number, number],
      inningRuns: [[0, 1], [5]] as [number[], number[]],
    };
    expect(inningsOf(1, { ...ahead, gameOver: true })).toBe("5 0 0 0 0 0 0 0 X");
    expect(inningsOf(0, { ...ahead, gameOver: true })).toBe("0 1 0 0 0 0 0 0 0");
    expect(inningsOf(1, { ...ahead, gameOver: false })).toBe("5 0 0 0 0 0 0 0 0");
  });

  it("shows the runs of a walk-off, in the ninth and in extra innings", () => {
    const over = { atBat: 1 as const, gameOver: true };
    const ninth: [number[], number[]] = [[2], [1, 0, 0, 0, 0, 0, 0, 0, 2]];
    expect(inningsOf(1, { ...over, inning: 9, score: [2, 3], inningRuns: ninth })).toBe(
      "1 0 0 0 0 0 0 0 2",
    );
    const tenth: [number[], number[]] = [[], [0, 0, 0, 0, 0, 0, 0, 0, 0, 1]];
    expect(inningsOf(1, { ...over, inning: 10, score: [0, 1], inningRuns: tenth })).toBe(
      "0 0 0 0 0 0 0 0 0 1",
    );
  });

  it("doesn't guess for an old save without its runs by inning", () => {
    const old = { inning: 9, atBat: 1 as const, gameOver: true, score: [4, 5] as [number, number] };
    expect(inningsOf(1, { ...old, inningRuns: [[], []] })).toBe("0 0 0 0 0 0 0 0 0");
  });

  it("shows a nought when the home team batted in the last inning and lost", () => {
    // Its last out has already turned to the next inning.
    const lost = { inning: 10, atBat: 0 as const, gameOver: true };
    expect(inningsOf(1, { ...lost, score: [4, 1], inningRuns: [[4], [1]] })).toBe(
      "1 0 0 0 0 0 0 0 0",
    );
  });
});

// ---------------------------------------------------------------------------
// LineScore component
// ---------------------------------------------------------------------------
describe("LineScore", () => {
  it("shows both team names", () => {
    renderWithContext(
      <LineScore />,
      makeContextValue({ teams: ["ct_linescore_away", "ct_linescore_home"] }),
    );
    // Each team name is rendered in two spans (mobile label + full label) for
    // responsive CSS toggling — use getAllByText to handle both occurrences.
    expect(screen.getAllByText("Red Sox").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Yankees").length).toBeGreaterThanOrEqual(1);
  });

  it("shows fallback for unknown custom team IDs", () => {
    // Unknown ct_* IDs — component renders without crashing; empty labels are the fallback.
    renderWithContext(
      <LineScore />,
      makeContextValue({ teams: ["ct_unknown_away", "ct_unknown_home"] }),
    );
    expect(screen.getByTestId("scoreboard")).toBeInTheDocument();
  });

  it("shows R (runs) totals for each team", () => {
    renderWithContext(<LineScore />, makeContextValue({ score: [4, 2] }));
    const values = screen.getAllByText(/^[0-9]+$/).map((c) => c.textContent);
    expect(values).toContain("4");
    expect(values).toContain("2");
  });

  it("shows FINAL banner when gameOver is true", () => {
    renderWithContext(<LineScore />, makeContextValue({ gameOver: true }));
    expect(screen.getByTestId("game-over-banner")).toBeInTheDocument();
  });

  it("does not show FINAL banner when game is in progress", () => {
    renderWithContext(<LineScore />, makeContextValue({ gameOver: false }));
    expect(screen.queryByTestId("game-over-banner")).not.toBeInTheDocument();
  });

  it("renders BSO dot groups (B / S / O labels)", () => {
    renderWithContext(<LineScore />, makeContextValue({ balls: 2, strikes: 1, outs: 1 }));
    expect(screen.getByText("B")).toBeInTheDocument();
    expect(screen.getByText("S")).toBeInTheDocument();
    expect(screen.getByText("O")).toBeInTheDocument();
  });

  it("shows inning numbers in header row", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 3 }));
    expect(screen.getAllByText("1").length).toBeGreaterThan(0);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
  });

  it("shows only 9 inning columns when game ends after regulation play", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 10, atBat: 0, gameOver: true }));
    expect(screen.queryByText("10")).not.toBeInTheDocument();
    expect(screen.getByText("9")).toBeInTheDocument();
  });

  it("shows 9 inning columns for a walk-off win in the bottom of the 9th", () => {
    // Walk-off: atBat === 1, inning === 9 — no increment happened, so no adjustment needed.
    renderWithContext(<LineScore />, makeContextValue({ inning: 9, atBat: 1, gameOver: true }));
    expect(screen.getByText("9")).toBeInTheDocument();
    expect(screen.queryByText("10")).not.toBeInTheDocument();
  });

  it("shows 10 inning columns for a real extra-inning game in progress", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 10, atBat: 0, gameOver: false }));
    expect(screen.getAllByText("10").length).toBeGreaterThan(0);
  });

  it("shows only 10 inning columns when extra-inning game ends after the 10th inning", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 11, atBat: 0, gameOver: true }));
    expect(screen.queryByText("11")).not.toBeInTheDocument();
    expect(screen.getAllByText("10").length).toBeGreaterThan(0);
  });

  it("shows EXTRA INNINGS banner when inning > 9 and game is in progress", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 10, gameOver: false }));
    expect(screen.getByText("EXTRA INNINGS")).toBeInTheDocument();
  });

  it("does not show EXTRA INNINGS banner when gameOver is true", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 10, gameOver: true }));
    expect(screen.queryByText("EXTRA INNINGS")).not.toBeInTheDocument();
  });

  it("does not show EXTRA INNINGS banner in inning 9 or earlier", () => {
    renderWithContext(<LineScore />, makeContextValue({ inning: 9, gameOver: false }));
    expect(screen.queryByText("EXTRA INNINGS")).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// F5 BSO accessibility (Story 6.1)
// ---------------------------------------------------------------------------
describe("LineScore — BSO accessibility (F5)", () => {
  it("renders BSO status container with role=status, aria-live=polite, aria-atomic=true", () => {
    renderWithContext(<LineScore />, makeContextValue({ balls: 2, strikes: 1, outs: 0 }));
    const status = document.querySelector('[role="status"]');
    expect(status).toBeInTheDocument();
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
  });

  it("computes plural aria-label correctly for balls > 1, strikes > 1, outs > 1", () => {
    renderWithContext(<LineScore />, makeContextValue({ balls: 3, strikes: 2, outs: 1 }));
    const status = document.querySelector('[role="status"]');
    expect(status).toHaveAttribute("aria-label", "Count: 3 balls, 2 strikes, 1 out");
  });

  it("computes singular aria-label for balls=1, strikes=1, outs=1", () => {
    renderWithContext(<LineScore />, makeContextValue({ balls: 1, strikes: 1, outs: 1 }));
    const status = document.querySelector('[role="status"]');
    expect(status).toHaveAttribute("aria-label", "Count: 1 ball, 1 strike, 1 out");
  });

  it("renders visually-hidden DOM text matching the count so live regions announce reliably", () => {
    renderWithContext(<LineScore />, makeContextValue({ balls: 2, strikes: 1, outs: 0 }));
    // The count must exist as actual text in the DOM (not only in aria-label)
    // so screen readers that watch for text mutations can announce the update.
    expect(screen.getByText("Count: 2 balls, 1 strike, 0 outs")).toBeInTheDocument();
  });
});

describe("LineScore — errors and weather", () => {
  it("shows each team's own fielding errors, zeros included", () => {
    const error = { inning: 1, playerId: "p1", position: "SS", kind: "bobble" } as const;
    renderWithContext(
      <LineScore />,
      makeContextValue({
        errorLog: [
          { ...error, team: 1 },
          { ...error, team: 1 },
        ],
      }),
    );
    expect(screen.getByRole("columnheader", { name: "Errors" })).toHaveTextContent("E");
    const errorsByRow = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => row.lastElementChild?.textContent);
    expect(errorsByRow).toEqual(["0", "2"]);
  });

  it("shows no weather for a save from before games had any", () => {
    renderWithContext(<LineScore />, makeContextValue({ weather: null }));
    expect(screen.queryByTestId("weather")).not.toBeInTheDocument();
  });

  it("says when the game is played", () => {
    const weather = { temperatureF: 72, windMph: 0, windTowardDeg: 0 };
    renderWithContext(<LineScore />, makeContextValue({ weather, timeOfDay: "night" }));
    expect(screen.getByTestId("weather")).toHaveTextContent("Night game. Mild, 72 degrees");
  });

  it("shows the weather", () => {
    renderWithContext(
      <LineScore />,
      makeContextValue({ weather: { temperatureF: 82, windMph: 9, windTowardDeg: 0 } }),
    );
    expect(screen.getByTestId("weather")).toHaveTextContent(
      "Warm, 82 degrees, wind blowing out to center.",
    );
  });
});

describe("LineScore - the last pitch", () => {
  const pitch: PitchRecord = {
    pitchKey: 3,
    batterId: "b",
    pitcherId: "p",
    batterSide: "R",
    pitcherHand: "R",
    pitchType: "slider",
    outcome: "ball",
    bunt: false,
    balls: 0,
    strikes: 0,
    location: { x: 0, y: 0 },
  };

  it("shows its speed and kind next to the count", () => {
    const reading = { pitch: "slider" as const, milesPerHour: 86 };
    renderWithContext(<LineScore />, makeContextValue({ atBatPitches: [{ ...pitch, reading }] }));
    expect(screen.getByTestId("last-pitch")).toHaveTextContent("86 mph Slider");
    expect(screen.getByText(/^Count: .*Last pitch: 86 mph Slider$/)).toBeInTheDocument();
  });

  it("makes no speed up for a pitch that has none", () => {
    renderWithContext(<LineScore />, makeContextValue({ atBatPitches: [pitch] }));
    expect(screen.queryByTestId("last-pitch")).not.toBeInTheDocument();
    expect(screen.queryByText(/mph/)).not.toBeInTheDocument();
  });
});

describe("LineScore under the 3D picture", () => {
  it("is the table and the weather, as the picture has the count", () => {
    const errorLog = [
      { inning: 1, team: 1 as const, playerId: "p", position: "SS", kind: "throw" as const },
    ];
    const weather = { temperatureF: 80, windMph: 0, windTowardDeg: 0 };
    renderWithContext(
      <LineScore tableOnly />,
      makeContextValue({ errorLog, score: [2, 5], weather }),
    );
    expect(screen.getByTestId("weather")).toBeInTheDocument();
    const rows = screen.getAllByRole("row").slice(1);
    const lastCells = rows.map((row) =>
      [...row.querySelectorAll("td")].slice(-3).map((cell) => cell.textContent),
    );
    expect(lastCells).toEqual([
      ["2", "0", "0"],
      ["5", "0", "1"],
    ]);
    // A second one would read the count out loud twice.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("scoreboard")).not.toBeInTheDocument();
  });
});
