import * as React from "react";

import type { GameBreakdown, TeamBreakdown } from "@feat/leagues/storage/gameBreakdown";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

import SeasonGamePage from "./index";
import { type LoadedBreakdown, useGameBreakdown } from "./useGameBreakdown";

vi.mock("./useGameBreakdown", () => ({ useGameBreakdown: vi.fn() }));

const batter = (
  playerId: string,
  batting: Partial<BatterGameStatRecord["batting"]> = {},
): BatterGameStatRecord =>
  ({
    playerId,
    nameAtGameTime: `Name ${playerId}`,
    batting: {
      atBats: 4,
      hits: 0,
      walks: 0,
      strikeouts: 0,
      rbi: 0,
      singles: 0,
      doubles: 0,
      triples: 0,
      homers: 0,
      sacFlies: 0,
      ...batting,
    },
  }) as BatterGameStatRecord;

const pitcher = (
  playerId: string,
  stats: Partial<PitcherGameStatRecord> = {},
): PitcherGameStatRecord =>
  ({
    playerId,
    nameAtGameTime: `Name ${playerId}`,
    outsPitched: 27,
    hitsAllowed: 0,
    walksAllowed: 0,
    strikeoutsRecorded: 0,
    runsAllowed: 0,
    earnedRuns: 0,
    saves: 0,
    holds: 0,
    blownSaves: 0,
    ...stats,
  }) as PitcherGameStatRecord;

const team = (key: string, overrides: Partial<TeamBreakdown>): TeamBreakdown => ({
  names: { full: `${key} Club`, short: key },
  seasonTeamId: `st_${key}`,
  customTeamId: `ct_${key}`,
  logo: { id: `ct_${key}`, name: `${key} Club` },
  playersWithSeasonPage: new Set(["h1"]),
  runs: 0,
  hits: 0,
  errors: null,
  errorsBy: [],
  batters: [],
  substitutes: new Set(),
  pitchers: [],
  ...overrides,
});

const playedGame: GameBreakdown = {
  playoffGame: null,
  gameDay: 2,
  timeOfDay: "sunset",
  innings: 9,
  lineScore: [
    [0, 0, 0, 1, 0, 0, 0, 0, 0],
    [3, 0, 0, 0, 0, 0, 0, 0, 0],
  ],
  teams: [
    team("AWY", {
      runs: 1,
      hits: 5,
      batters: [batter("a1", { hits: 2, doubles: 2 })],
      pitchers: [pitcher("ap", { outsPitched: 24, runsAllowed: 3 })],
    }),
    team("HOM", {
      runs: 3,
      hits: 7,
      batters: [batter("h1", { hits: 1, homers: 1, rbi: 3 }), batter("h2", { hits: 1 })],
      pitchers: [
        pitcher("hp", { outsPitched: 19, runsAllowed: 1 }),
        pitcher("hc", { outsPitched: 8, saves: 1 }),
      ],
    }),
  ],
  pitchersOfRecord: { winnerId: "hp", loserId: "ap" },
  missing: [],
};

const Address = () => <output>{useLocation().pathname}</output>;

const open = (loaded: LoadedBreakdown | GameBreakdown, state?: object) => {
  vi.mocked(useGameBreakdown).mockReturnValue(
    "status" in loaded ? loaded : { status: "ready", breakdown: loaded },
  );
  render(
    <MemoryRouter
      initialEntries={["/before", { pathname: "/leagues/s_1/games/sg_1", state }]}
      initialIndex={1}
    >
      <Routes>
        <Route path="/leagues/:seasonId/games/:seasonGameId" element={<SeasonGamePage />} />
        <Route path="*" element={null} />
      </Routes>
      <Address />
    </MemoryRouter>,
  );
};

const cellsOf = (row: HTMLElement) =>
  within(row)
    .getAllByRole("cell")
    .map((cell) => cell.textContent);

describe("SeasonGamePage", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows the runs by inning, with an X for the half that wasn't needed", () => {
    open(playedGame);
    expect(useGameBreakdown).toHaveBeenCalledWith("sg_1");
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("AWY Club @ HOM Club");
    expect(screen.getByText("Day 3 · Final · Sunset game")).toBeInTheDocument();
    const [, away, home] = within(
      screen.getByRole("table", { name: "Runs by inning" }),
    ).getAllByRole("row");
    expect(cellsOf(away).slice(-3)).toEqual(["0", "1", "5"]);
    expect(cellsOf(home).slice(-3)).toEqual(["X", "3", "7"]);
  });

  it("names the winning, losing and saving pitcher", () => {
    open(playedGame);
    expect(screen.getByTestId("pitcher-results")).toHaveTextContent(
      "Win:Name hpLoss:Name apSave:Name hc",
    );
    const pitching = within(screen.getByRole("table", { name: "HOM Club pitching" }));
    expect(pitching.getByRole("row", { name: /Name hp \(W\) 6\.1 0 1/ })).toBeInTheDocument();
    expect(pitching.getByRole("row", { name: /Name hc \(SV\) 2\.2/ })).toBeInTheDocument();
    expect(pitching.getByRole("row", { name: /Total 9\.0/ })).toBeInTheDocument();
  });

  it("shows each team's batting, with extra-base hits below it", () => {
    open(playedGame);
    const batting = within(screen.getByRole("table", { name: "HOM Club batting" }));
    expect(cellsOf(batting.getByRole("row", { name: /Total/ }))).toEqual([
      "Total",
      "8",
      "2",
      "3",
      "0",
      "0",
    ]);
    expect(screen.getByText("Name h1", { selector: "p" })).toHaveTextContent("HR: Name h1");
    expect(screen.getByText("Name a1 2", { selector: "p" })).toHaveTextContent("2B: Name a1 2");
  });

  it("sets a substitute a little to the right of the player they came in for", () => {
    const [away, home] = playedGame.teams;
    open({ ...playedGame, teams: [away, { ...home, substitutes: new Set(["h2"]) }] });
    const batting = within(screen.getByRole("table", { name: "HOM Club batting" }));
    const left = (name: string) =>
      getComputedStyle(batting.getByText(name).closest("td")!).paddingLeft;
    expect(parseFloat(left("Name h1"))).toBe(0);
    expect(parseFloat(left("Name h2"))).toBeGreaterThan(0);
  });

  it("shows errors only for games that kept them", () => {
    open(playedGame);
    expect(screen.queryByRole("columnheader", { name: "Errors" })).not.toBeInTheDocument();
    cleanup();
    const [away, home] = playedGame.teams;
    open({
      ...playedGame,
      teams: [
        { ...away, errors: 2 },
        { ...home, errors: 0 },
      ],
    });
    const lineScore = within(screen.getByRole("table", { name: "Runs by inning" }));
    expect(lineScore.getByRole("columnheader", { name: "Errors" })).toHaveTextContent("E");
    expect(cellsOf(lineScore.getByRole("row", { name: /AWY/ })).at(-1)).toBe("2");
  });

  it("lists who made errors under that team's batting", () => {
    const [away, home] = playedGame.teams;
    const [ames, bird] = ["Ann Ames", "Bo Bird"].map((name) => ({ playerId: name, name }));
    open({
      ...playedGame,
      teams: [away, { ...home, errors: 3, errorsBy: [ames, bird, ames] }],
    });
    expect(screen.getByRole("region", { name: "HOM Club" })).toHaveTextContent(
      "E: Ann Ames 2, Bo Bird",
    );
    expect(screen.getByRole("region", { name: "AWY Club" })).not.toHaveTextContent("E:");
  });

  it("opens a player's season stats from their name", () => {
    open(playedGame);
    fireEvent.click(screen.getByRole("button", { name: "Name h1" }));
    expect(screen.getByRole("status")).toHaveTextContent("/leagues/s_1/teams/st_HOM/players/h1");
  });

  it("opens the career of a player whose season page leaves this game out", () => {
    open(playedGame);
    fireEvent.click(screen.getByRole("button", { name: "Name h2" }));
    expect(screen.getByRole("status")).toHaveTextContent("/stats/ct_HOM/players/h2");
  });

  it("ignores the second tap of a double tap on a name", () => {
    open(playedGame);
    fireEvent.click(screen.getByRole("button", { name: "Name h1" }), { detail: 2 });
    expect(screen.getByRole("status")).toHaveTextContent("/leagues/s_1/games/sg_1");
  });

  it("says how many innings an extra-inning game took", () => {
    open({ ...playedGame, innings: 11 });
    expect(screen.getByText("Day 3 · Final (11) · Sunset game")).toBeInTheDocument();
  });

  it.each([
    ["never-played", /skipped games were really played/],
    ["forfeit", /9–0 forfeit/],
  ] as const)("explains a game that was %s and shows only its score", (part, note) => {
    const teams: GameBreakdown["teams"] = [team("AWY", { runs: 2 }), team("HOM", { runs: 6 })];
    open({ ...playedGame, teams, lineScore: null, pitchersOfRecord: null, missing: [part] });
    expect(screen.getByTestId(`missing-${part}`)).toHaveTextContent(note);
    expect(screen.getByTestId("final-score")).toHaveTextContent("AWY 2, HOM 6");
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.queryByTestId("pitcher-results")).not.toBeInTheDocument();
    // Nobody played a forfeit, at any time of day.
    expect(screen.queryAllByText(/Sunset game/)).toHaveLength(part === "forfeit" ? 0 : 1);
  });

  it("credits no pitcher when the runs by inning weren't saved", () => {
    open({ ...playedGame, lineScore: null, pitchersOfRecord: null, missing: ["line-score"] });
    expect(screen.getByTestId("missing-line-score")).toHaveTextContent(
      "the winning and losing pitcher aren't known",
    );
    expect(screen.queryByTestId("pitcher-results")).not.toBeInTheDocument();
    expect(screen.queryByText(/SV/)).not.toBeInTheDocument();
  });

  it.each([
    ["loading", "Loading the game."],
    ["failed", "Go back and try again."],
    ["not-found", /isn't finished/],
  ] as const)("has a message when the game is %s", (status, text) => {
    open({ status });
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("goes back to the page it was opened from", () => {
    open(playedGame, { openedFrom: "Boise Owls" });
    fireEvent.click(screen.getByRole("button", { name: "Back to Boise Owls" }));
    expect(screen.getByRole("status")).toHaveTextContent("/before");
  });

  it("goes to the season's schedule when it was opened from a link", () => {
    open(playedGame);
    fireEvent.click(screen.getByRole("button", { name: "Back to Schedule" }));
    expect(screen.getByRole("status")).toHaveTextContent("/leagues/s_1/schedule");
  });
});
