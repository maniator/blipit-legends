import "fake-indexeddb/auto";

import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import SeasonTeamPage from "@feat/leagues/pages/SeasonTeamPage";
import type { SeasonPlayerLocationState } from "@feat/leagues/utils/leaguePaths";
import { seasonPlayerPath, seasonTeamPath } from "@feat/leagues/utils/leaguePaths";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { PlayerRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import SeasonPlayerPage from "./index";

vi.mock("@storage/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@storage/db")>();
  const mockedGetDb = vi.fn();
  return {
    ...actual,
    getDb: mockedGetDb,
    teamsCollection: async () => (await mockedGetDb()).teams,
  };
});

const SEASON = "s_1";
const TEAM = "st_us";

let db: BallgameDb;

const player = (id: string, name: string, role: "batter" | "pitcher", rest: object) => ({
  id,
  name,
  role,
  ...rest,
});

// No team is stored in the teams collection: both were deleted after the season began.
const addSeason = async () => {
  await db.seasons.insert({
    id: SEASON,
    name: "Tomato Ball",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [],
    currentGameDay: 3,
    rulesetVersion: 1,
  });
  const team = (id: string, customTeamId: string, rosterSnapshot: Record<string, unknown>) => ({
    id,
    seasonId: SEASON,
    leagueId: "lg",
    customTeamId,
    rosterSnapshot,
    wins: 0,
    losses: 0,
    ties: 0,
    runDifferential: 0,
  });
  await db.seasonTeams.bulkInsert([
    team(TEAM, "ct_us", {
      city: "Gumbo",
      name: "Nibblers",
      lineup: [player("p_zion", "Zion Ellis", "batter", { position: "C" })],
      bench: [player("p_hayes", "Morgan Hayes", "batter", { position: "IF" })],
      pitchers: [player("p_west", "Indy West", "pitcher", { position: "P", pitchingRole: "SP" })],
    }),
    team("st_them", "ct_them", { city: "Harbor", name: "Gulls" }),
  ]);
};

const addSeasonGame = (id: string, gameDay: number, status: "completed" | "in_progress") =>
  db.seasonGames.insert({
    id,
    seasonId: SEASON,
    gameDay,
    homeSeasonTeamId: TEAM,
    awaySeasonTeamId: "st_them",
    seriesId: "ser",
    status,
    boxscore: status === "completed" ? { homeScore: 3, awayScore: 1, innings: 9 } : null,
    derivedSeed: id,
  });

const addStats = (gameId: string, hits: number, strikeouts: number) => {
  const line = { teamId: "ct_us", opponentTeamId: "ct_them" };
  return GameHistoryStore.commitCompletedGame(
    gameId,
    {
      playedAt: 1,
      seed: "x",
      rngState: 1,
      homeTeamId: "ct_us",
      awayTeamId: "ct_them",
      homeScore: 3,
      awayScore: 1,
      innings: 9,
    },
    [
      {
        ...line,
        gameId,
        playerId: "p_zion",
        nameAtGameTime: "Zion Ellis",
        role: "batter",
        batting: {
          atBats: 10,
          hits,
          walks: 0,
          strikeouts: 0,
          rbi: 0,
          singles: hits,
          doubles: 0,
          triples: 0,
          homers: 0,
          sacFlies: 0,
        },
      },
    ],
    [
      {
        ...line,
        gameId,
        playerId: "p_west",
        nameAtGameTime: "Indy West",
        outsPitched: 27,
        battersFaced: 30,
        pitchesThrown: 100,
        hitsAllowed: 5,
        walksAllowed: 1,
        strikeoutsRecorded: strikeouts,
        homersAllowed: 0,
        runsAllowed: 1,
        earnedRuns: 1,
        saves: 0,
        holds: 0,
        blownSaves: 0,
      },
    ],
  );
};

const PAGE_BEFORE = "/leagues/s_1/games/sg_1";

const open = (path: string, state: SeasonPlayerLocationState = null) => {
  const router = createMemoryRouter(
    [
      { path: "/leagues/:seasonId/teams/:seasonTeamId", element: <SeasonTeamPage /> },
      {
        path: "/leagues/:seasonId/teams/:seasonTeamId/players/:playerId",
        element: <SeasonPlayerPage />,
      },
      { path: "*", element: <p>Elsewhere</p> },
    ],
    { initialEntries: [PAGE_BEFORE, { pathname: path, state }], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  return router;
};

/** What each table on the page shows, as rows of cell texts under the header row. */
const tables = () =>
  screen.getAllByRole("table").map((table) =>
    within(table)
      .getAllByRole("row")
      .map((row) => [...row.children].map((cell) => cell.textContent)),
  );

const zion = seasonPlayerPath(SEASON, TEAM, "p_zion");

describe("SeasonPlayerPage", () => {
  beforeEach(async () => {
    db = await createTestDb(getRxStorageMemory());
    vi.mocked(getDb).mockResolvedValue(db);
    await addSeason();
  });

  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it.each([
    ["Zion Ellis", "C"],
    ["Morgan Hayes", "IF"],
    ["Indy West", "SP"],
  ])("opens from the team page for %s, and Back returns to the team", async (name, position) => {
    const router = open(seasonTeamPath(SEASON, TEAM));
    fireEvent.click(await screen.findByRole("link", { name: new RegExp(name) }));

    expect(await screen.findByRole("heading", { name })).toBeInTheDocument();
    expect(screen.getByText(position)).toBeInTheDocument();
    expect(await screen.findByText(/No games yet/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Back to Gumbo Nibblers" }));
    await waitFor(() => expect(router.state.location.pathname).toBe(seasonTeamPath(SEASON, TEAM)));
  });

  it("shows the number the player wears now, on the team page and on their own", async () => {
    await db.players.insert({
      teamId: "ct_us",
      section: "lineup",
      orderIndex: 0,
      jerseyNumber: 7,
      ...player("p_zion", "Zion Ellis", "batter", { position: "C" }),
      schemaVersion: 1,
    } as PlayerRecord);
    open(seasonTeamPath(SEASON, TEAM));
    fireEvent.click(await screen.findByRole("link", { name: "7 Zion Ellis C" }));
    expect(await screen.findByRole("heading", { name: "Zion Ellis" })).toBeInTheDocument();
    expect(await screen.findByTestId("shirt-number")).toHaveTextContent("7");
  });

  it("starts with this season's games, on a card with the whole career", async () => {
    await addSeasonGame("sg_late", 2, "completed");
    await addSeasonGame("sg_early", 0, "completed");
    await addSeasonGame("sg_open", 3, "in_progress");
    await addStats("sg_late", 3, 7);
    await addStats("sg_early", 1, 4);
    await addStats("sg_open", 5, 1);
    await addStats("game_1", 9, 2);
    open(zion);

    await screen.findByText("Career");
    expect(screen.getByRole("status")).toHaveTextContent("Tomato Ball, Season 1: 2 games");
    const [card, log] = tables();
    // The game that is still being played isn't in it, and exhibitions stand apart.
    expect(card.slice(1).map((row) => [row[0], ...row.slice(1, 4), row.at(-1)])).toEqual([
      ["Tomato Ball", "Tomato Ball"],
      ["Season 1Playing now", "2", "20", "4", ".200"],
      ["CareerRegular seasons", "2", "20", "4", ".200"],
      ["Exhibitions", "1", "10", "9", ".900"],
    ]);
    expect(log[0][0]).toBe("Day");
    // The latest first, with the name of a team that no longer exists.
    expect(log.slice(1).map((row) => row.slice(0, 2))).toEqual([
      ["3", "Harbor Gulls"],
      ["1", "Harbor Gulls"],
    ]);

    fireEvent.click(screen.getByRole("button", { name: "Exhibitions" }));
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Exhibitions: 1 game"),
    );
    expect(tables()[1][0][0]).toBe("Date");
  });

  it("says so when the player has no games this season", async () => {
    await addStats("game_1", 9, 2);
    open(zion);
    await screen.findByText("Exhibitions");
    expect(screen.getByRole("status")).toHaveTextContent(
      "No regular-season games this season. All games: 1 game",
    );
  });

  it("never says that nothing is there while it is still looking", async () => {
    await addSeasonGame("sg_1", 0, "completed");
    await addStats("sg_1", 1, 7);
    const seen: string[] = [];
    const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ""));
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    open(zion);
    await screen.findByText("Career");
    observer.disconnect();
    expect(seen.join()).toContain("Career");
    expect(seen.join()).not.toMatch(/not found|No games yet|no games yet/);
  });

  it("shows a pitcher's pitching", async () => {
    await addSeasonGame("sg_1", 0, "completed");
    await addStats("sg_1", 1, 7);
    open(seasonPlayerPath(SEASON, TEAM, "p_west"));

    expect(await screen.findByRole("table", { name: "Pitching by season" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Batting" })).not.toBeInTheDocument();
    const [header, , season] = tables()[0];
    expect(header.slice(0, 3)).toEqual(["Season", "G", "IP"]);
    expect(season.slice(1, 3)).toEqual(["1", "9.0"]);
  });

  it("goes through the team without adding steps to Back", async () => {
    const router = open(zion, { openedFrom: "Box score" });
    expect(await screen.findByRole("button", { name: "Previous player" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Next player" }));
    fireEvent.click(await screen.findByRole("button", { name: "Next player" }));

    expect(await screen.findByRole("heading", { name: /Indy West/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next player" })).toBeDisabled();
    expect(router.state.historyAction).toBe("REPLACE");

    fireEvent.click(screen.getByRole("button", { name: "Back to Box score" }));
    await waitFor(() => expect(router.state.location.pathname).toBe(PAGE_BEFORE));
    // Not a new visit, which would open at the top.
    expect(router.state.historyAction).toBe("POP");
  });

  it("says so when the player isn't on the team", async () => {
    open(seasonPlayerPath(SEASON, TEAM, "nobody"));
    expect(await screen.findByText("Player not found")).toBeInTheDocument();
  });
});
