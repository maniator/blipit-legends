import "fake-indexeddb/auto";

import * as React from "react";

import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, parsePath, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { TeamPlayer, TeamWithRoster } from "@storage/types";
import { addGame, addLongCareer, addSeason } from "@test/helpers/careers";
import { createTestDb } from "@test/helpers/db";

import PlayerCareerPage from "./index";

vi.mock("@storage/db", async (importOriginal) => {
  const mockedGetDb = vi.fn();
  return {
    ...(await importOriginal<typeof import("@storage/db")>()),
    getDb: mockedGetDb,
    teamsCollection: async () => (await mockedGetDb()).teams,
  };
});
vi.mock("@shared/hooks/useTeamWithRoster", () => ({ useTeamWithRoster: vi.fn() }));

let db: BallgameDb;

const player = (id: string, name: string, rest: Partial<TeamPlayer> = {}) =>
  ({ id, name, role: "batter", ...rest }) as TeamPlayer;

const ROSTER: TeamWithRoster = {
  id: "us",
  name: "Nibblers",
  city: "Gumbo",
  nameLowercase: "nibblers",
  schemaVersion: 1,
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
  roster: {
    schemaVersion: 1,
    lineup: [player("bat", "Zion Ellis", { position: "SS", handedness: "L", jerseyNumber: 7 })],
    bench: [player("sub", "Morgan Hayes")],
    pitchers: [
      player("arm", "Indy West", { role: "pitcher", pitchingRole: "SP", handedness: "R" }),
    ],
  },
  metadata: { archived: false },
};

const open = (path: string, state: unknown = null) => {
  const router = createMemoryRouter(
    [
      { path: "/stats/:teamId/players/:playerId", element: <PlayerCareerPage /> },
      { path: "/stats/players/:playerId", element: <PlayerCareerPage /> },
      { path: "*", element: <p>Elsewhere</p> },
    ],
    { initialEntries: ["/before", { ...parsePath(path), state }], initialIndex: 1 },
  );
  render(<RouterProvider router={router} />);
  return router;
};

const rowsOf = (name: string) =>
  within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => [...row.children].map((cell) => cell.textContent));

describe("PlayerCareerPage", () => {
  beforeEach(async () => {
    db = await createTestDb(getRxStorageMemory());
    vi.mocked(getDb).mockResolvedValue(db);
    vi.mocked(useTeamWithRoster).mockReturnValue(ROSTER);
  });

  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it("shows who the player is, also before the first game", async () => {
    open("/stats/us/players/bat");
    const card = within(await screen.findByTestId("player-card"));
    expect(card.getByRole("heading", { name: "Zion Ellis" })).toBeInTheDocument();
    expect(card.getByTestId("shirt-number")).toHaveTextContent("7");
    expect(card.getByText("Gumbo Nibblers")).toBeInTheDocument();
    expect(card.getByText("SS")).toBeInTheDocument();
    expect(card.getByText("Bats left")).toBeInTheDocument();
    expect(card.getByText(/No games yet/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("never shows an id in place of a name", async () => {
    open("/stats/us/players/pl_nobody");
    expect(await screen.findByRole("heading", { name: "Unknown Player" })).toBeInTheDocument();
    expect(screen.queryByText(/pl_nobody/)).not.toBeInTheDocument();
  });

  it("says that a player has left the team", async () => {
    await addGame(db, { id: "game_1", batting: { gone: { atBats: 4, hits: 1 } } });
    open("/stats/us/players/gone");
    expect(await screen.findByRole("heading", { name: "Name gone" })).toBeInTheDocument();
    expect(screen.getByText("Used to play for the Gumbo Nibblers")).toBeInTheDocument();
  });

  it("shows an empty card when the stats can't be read", async () => {
    vi.mocked(getDb).mockRejectedValue(new Error("no database"));
    open("/stats/us/players/bat");
    expect(await screen.findByText(/No games yet/)).toBeInTheDocument();
  });

  it("goes through the roster without adding steps to Back", async () => {
    const router = open("/stats/us/players/bat", { isFromTeam: true });
    expect(await screen.findByTestId("player-career-prev")).toBeDisabled();
    fireEvent.click(screen.getByTestId("player-career-next"));
    expect(await screen.findByRole("heading", { name: "Morgan Hayes" })).toBeInTheDocument();
    expect(router.state.historyAction).toBe("REPLACE");
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/before"));
  });

  it("goes back to the team when it wasn't opened from there", async () => {
    const router = open("/stats/us/players/bat");
    fireEvent.click(await screen.findByRole("button", { name: "Go back" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/stats/us"));
  });

  it("works without a team in the address", async () => {
    vi.mocked(useTeamWithRoster).mockReturnValue(null);
    await addGame(db, { id: "game_1", batting: { bat: { atBats: 4, hits: 1 } } });
    const router = open("/stats/players/bat");
    expect(await screen.findByRole("heading", { name: "Name bat" })).toBeInTheDocument();
    expect(screen.queryByTestId("player-career-prev")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/stats"));
  });

  describe("with a long career", () => {
    beforeEach(() => addLongCareer(db));

    it("lists the seasons as on a card, and the career leaves out what isn't one", async () => {
      open("/stats/us/players/bat");
      fireEvent.click(await screen.findByRole("button", { name: "Show all 17 seasons" }));
      const rows = rowsOf("Batting by season");
      const seasons = rows.filter(([name]) => /^Season/.test(name!));
      expect(seasons).toHaveLength(17);
      // The latest at the bottom, just above the career.
      expect(seasons.at(-1)![0]).toBe("Season 3Playing now");
      const games = (label: string) => rows.find(([name]) => name!.startsWith(label))!.slice(1, 4);
      // 17 seasons of two games, and the older one.
      expect(games("Career")).toEqual(["35", "140", "55"]);
      expect(games("Older")).toEqual(["1", "4", "4"]);
      expect(games("Playoffs")).toEqual(["1", "4", "3"]);
      expect(games("Exhibitions")).toEqual(["2", "8", "0"]);
    });

    it("lists the games behind a line, the latest five first", async () => {
      const router = open("/stats/us/players/bat");
      expect(await screen.findByRole("status")).toHaveTextContent("All games: 38 games");
      expect(rowsOf("Game log")).toHaveLength(5);
      fireEvent.click(screen.getByRole("button", { name: "Show all 38 games" }));
      expect(rowsOf("Game log")).toHaveLength(38);

      fireEvent.click(screen.getByRole("button", { name: /^Gamma League, Season 2/ }));
      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent("Gamma League, Season 2: 2 games"),
      );
      expect(router.state.location.search).toBe("?games=season%3AGamma2");
      expect(rowsOf("Game log").map(([day, , , hits]) => [day, hits])).toEqual([
        ["2", "1"],
        ["1", "2"],
      ]);
    });
  });

  it("starts with pitching for a pitcher who also bats", async () => {
    await addGame(db, {
      id: "game_1",
      batting: { arm: { atBats: 2, hits: 1 } },
      pitching: {
        arm: { outsPitched: 27, strikeoutsRecorded: 12, runsAllowed: 1, hitsAllowed: 4 },
      },
    });
    open("/stats/us/players/arm");
    expect(await screen.findByRole("table", { name: "Pitching by season" })).toBeInTheDocument();
    expect(screen.getByText("Throws right")).toBeInTheDocument();
    expect(screen.getByText(/Struck out 12 batters/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Batting" }));
    expect(screen.getByRole("table", { name: "Batting by season" })).toBeInTheDocument();
  });

  it("shows wins and losses only when they are known", async () => {
    await addSeason(db, { id: "s_1", name: "Alpha", teamIds: ["us", "them"] });
    const pitching = { arm: { outsPitched: 27, earnedRuns: 1, runsAllowed: 1 } };
    const decision = { winnerId: "arm", loserId: "x" };
    await addGame(db, { id: "sg_1", seasonId: "s_1", pitching, decision });
    await addGame(db, { id: "game_1", pitching });
    open("/stats/us/players/arm");
    await screen.findByRole("table", { name: "Pitching by season" });
    expect(screen.getByRole("columnheader", { name: "Wins and losses" })).toBeInTheDocument();
    const rows = rowsOf("Pitching by season");
    expect(rows.find(([name]) => name!.startsWith("Career"))![2]).toBe("1-0");
    expect(rows.find(([name]) => name === "Exhibitions")![2]).toBe("—");
  });

  it("works out wins and losses from the line score, as the box score does", async () => {
    await addSeason(db, { id: "s_1", name: "Alpha", teamIds: ["us", "them"] });
    const boxscore = {
      lineScore: [
        [0, 0, 0, 0, 0, 0, 0, 0, 0],
        [1, 0, 0, 0, 0, 0, 0, 0, 0],
      ],
      pitchers: [["foe"], ["arm"]],
    };
    await addGame(db, {
      id: "sg_1",
      seasonId: "s_1",
      score: [1, 0],
      pitching: { arm: { outsPitched: 27 }, foe: { outsPitched: 24, runsAllowed: 1 } },
      boxscore,
    });
    open("/stats/us/players/arm");
    await screen.findByRole("table", { name: "Pitching by season" });
    expect(rowsOf("Pitching by season").find(([name]) => name === "Career")![2]).toBe("1-0");
  });

  it("gives a title only to the team the player was on that season", async () => {
    const teamIds = ["us", "them", "champs"];
    await addSeason(db, { id: "s_1", name: "Alpha", teamIds, champion: "champs" });
    await addSeason(db, { id: "s_2", name: "Beta", teamIds, createdAt: 2 });
    const batting = { bat: { atBats: 4, hits: 1 } };
    await addGame(db, { id: "sg_1", seasonId: "s_1", batting });
    await addGame(db, { id: "sg_2", seasonId: "s_1", home: "champs", away: "them" });
    // Then the player went to the champions.
    await addGame(db, { id: "sg_3", seasonId: "s_2", home: "champs", away: "them", batting });
    open("/stats/us/players/bat");
    expect(await screen.findByText("Career")).toBeInTheDocument();
    expect(screen.queryByText(/champions/i)).not.toBeInTheDocument();
  });

  it("lists more numbers of the picked line, and keeps the pick for the next player", async () => {
    await addLongCareer(db);
    const router = open("/stats/us/players/bat");
    expect(await screen.findByText("Also in the career")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Gamma League, Season 2/ }));
    expect(await screen.findByText("Also in Gamma League, Season 2")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("player-career-next"));
    await screen.findByRole("heading", { name: "Morgan Hayes" });
    expect(router.state.location.search).toBe("?games=season%3AGamma2");
  });

  it("shows an old season that is picked, though old ones are folded away", async () => {
    await addLongCareer(db);
    open("/stats/us/players/bat?games=season:Alpha1");
    const row = await screen.findByRole("button", { name: "Alpha League, Season 1" });
    expect(row).toHaveAttribute("aria-pressed", "true");
  });

  it("lets someone who was only in the playoffs pick them", async () => {
    await addSeason(db, { id: "s_1", name: "Alpha", teamIds: ["us", "them"] });
    const batting = { bat: { atBats: 4, hits: 1 } };
    await addGame(db, { id: "s_1:final:1", seasonId: "s_1", batting });
    await addGame(db, { id: "game_1", batting });
    open("/stats/us/players/bat");
    const picker = await screen.findByTestId("career-games-select");
    fireEvent.change(picker, { target: { value: "playoffs:s_1" } });
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Alpha, Season 1, playoffs: 1 game"),
    );
  });

  it("doesn't let a tied game hide wins and losses", async () => {
    await addSeason(db, { id: "s_1", name: "Alpha", teamIds: ["us", "them"] });
    const pitching = { arm: { outsPitched: 27 } };
    const decision = { winnerId: "arm", loserId: "x" };
    await addGame(db, { id: "sg_1", seasonId: "s_1", pitching, decision });
    await addGame(db, { id: "sg_2", seasonId: "s_1", gameDay: 1, score: [2, 2], pitching });
    open("/stats/us/players/arm");
    await screen.findByText("Career");
    expect(rowsOf("Pitching by season").find(([name]) => name === "Career")![2]).toBe("1-0");
  });
});
