import "fake-indexeddb/auto";

import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import SeasonHomePage from "@feat/leagues/pages/SeasonHomePage";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { SeasonRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import LeaguesHubPage from "./index";

vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

let db: BallgameDb;

const TEAMS = { owls: "Owls", suns: "Suns", kings: "Kings" };
type TeamKey = keyof typeof TEAMS;

/** A season in which only the given games were played. */
const addSeason = async (id: string, overrides: Partial<SeasonRecord> = {}) => {
  await db.seasons.insert({
    id,
    name: `Season ${id}`,
    status: "complete",
    createdAt: 1,
    completedAt: Date.UTC(2026, 11, 22, 12),
    championTeamId: `${id}_owls`,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [],
    currentGameDay: 14,
    rulesetVersion: 1,
    ...overrides,
  });
  await db.seasonTeams.bulkInsert(
    Object.entries(TEAMS).map(([key, name]) => ({
      id: `${id}_${key}`,
      seasonId: id,
      leagueId: "lg",
      customTeamId: `ct_${key}`,
      rosterSnapshot: { city: "Reno", name, abbreviation: key.slice(0, 3).toUpperCase() },
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
};

type Side = [team: TeamKey, runs: number];

const addGame = (season: string, gameDay: number, [away, a]: Side, [home, h]: Side, line = true) =>
  db.seasonGames.insert({
    id: `${season}_g${gameDay}`,
    seasonId: season,
    gameDay,
    homeSeasonTeamId: `${season}_${home}`,
    awaySeasonTeamId: `${season}_${away}`,
    seriesId: "ser",
    status: "completed",
    boxscore: {
      homeScore: h,
      awayScore: a,
      ...(line && { lineScore: [[a, ...Array(8).fill(0)], [h]] }),
    },
    derivedSeed: "x",
  });

const addHomer = (gameId: string) =>
  GameHistoryStore.commitCompletedGame(
    gameId,
    {
      playedAt: 1,
      seed: "x",
      rngState: 1,
      homeTeamId: "ct_owls",
      awayTeamId: "ct_suns",
      homeScore: 1,
      awayScore: 0,
      innings: 9,
    },
    [
      {
        gameId,
        teamId: "ct_owls",
        opponentTeamId: "ct_suns",
        playerId: "p_zion",
        nameAtGameTime: "Zion Ellis",
        role: "batter",
        batting: {
          atBats: 4,
          hits: 1,
          walks: 0,
          strikeouts: 0,
          rbi: 1,
          singles: 0,
          doubles: 0,
          triples: 0,
          homers: 1,
          sacFlies: 0,
        },
      },
    ],
    [],
  );

const open = (path = "/leagues") => {
  const router = createMemoryRouter(
    [
      { path: "/leagues", element: <LeaguesHubPage /> },
      { path: "/leagues/:seasonId", element: <SeasonHomePage /> },
      { path: "*", element: <p>Elsewhere</p> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

describe("LeaguesHubPage after a season", () => {
  beforeEach(async () => {
    db = await createTestDb(getRxStorageMemory());
    vi.mocked(getDb).mockResolvedValue(db);
  });

  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it("celebrates the champion and says how close it was", async () => {
    await addSeason("a", { userCustomTeamId: "ct_kings" });
    await addGame("a", 0, ["suns", 0], ["owls", 6]);
    await addGame("a", 1, ["kings", 2], ["owls", 3]);
    await addGame("a", 2, ["kings", 1], ["suns", 4]);
    open();

    const card = await screen.findByTestId("champion-card");
    expect(within(card).getByRole("heading", { name: "Reno Owls" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Season a champions");
    expect(card).toHaveTextContent("2–0");
    expect(card).toHaveTextContent("1.000");
    expect(card).toHaveTextContent("+7");
    expect(card).toHaveTextContent("Finished 1 game ahead of Reno Suns.");
    expect(card).toHaveTextContent("Your team, Reno Kings, came 3rd at 0–2.");
    expect(screen.getByTestId("hub-start-new-season")).toHaveAttribute("href", "/leagues/new");
    expect(screen.getByTestId("best-game-biggest-win")).toHaveTextContent("Won by 6 · Day 1");
  });

  it("says when run differential decided it, and praises a player who managed the champion", async () => {
    await addSeason("a", { userCustomTeamId: "ct_owls" });
    await addGame("a", 0, ["kings", 0], ["owls", 6]);
    await addGame("a", 1, ["kings", 0], ["suns", 1]);
    open();
    const card = await screen.findByTestId("champion-card");
    expect(card).toHaveTextContent(
      "Finished level with Reno Suns and took the title on run differential.",
    );
    expect(card).toHaveTextContent("You managed them all the way.");
  });

  it("links the leaders to their season, and admits which games kept no stats", async () => {
    await addSeason("a");
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    await addGame("a", 1, ["suns", 0], ["owls", 9], false);
    await addHomer("a_g0");
    const router = open();

    const leader = await screen.findByTestId("leader-hr");
    expect(leader).toHaveTextContent("Home runs1Zion EllisOWL");
    expect(screen.getByText(/1 older game of this season kept no player stats/)).toBeVisible();
    // The game without a line score was never played, so it is no game to remember.
    expect(screen.getByTestId("best-game-biggest-win")).toHaveTextContent("Won by 1");
    fireEvent.click(leader);
    expect(router.state.location.pathname).toBe("/leagues/a/teams/a_owls/players/p_zion");
    expect(router.state.location.state).toEqual({ back: { to: "/leagues", label: "Leagues" } });
  });

  it("hangs a banner for every champion, newest first", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", { createdAt: 2, championTeamId: "b_suns" });
    open();
    const banners = within(await screen.findByTestId("champion-banners"));
    await banners.findByRole("link", { name: "Season a: Reno Owls" });
    expect(banners.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/leagues/new",
      "/leagues/b",
      "/leagues/a",
    ]);
    expect(screen.queryByTestId("hub-past-seasons")).not.toBeInTheDocument();
  });

  it("keeps earlier champions in view when the last season was abandoned", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", { createdAt: 2, status: "abandoned", championTeamId: null });
    open();
    expect(await screen.findByTestId("hub-view-champion")).toHaveTextContent(
      "View last season: Season b",
    );
    expect(screen.queryByTestId("season-recap")).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Season a: Reno Owls" })).toBeInTheDocument();
    expect(screen.getByTestId("hub-past-seasons")).toBeInTheDocument();
  });

  it("shows the same recap on the page of a finished season", async () => {
    await addSeason("a");
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    open("/leagues/a");
    expect(await screen.findByTestId("champion-card")).toHaveTextContent("Reno Owls");
    expect(screen.getByRole("table", { name: "Standings" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
