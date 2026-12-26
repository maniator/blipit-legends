import "fake-indexeddb/auto";

import * as React from "react";

import { FINAL_FORMAT, HEAD_TO_HEAD_RULESET } from "@blipit/league";
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { playNextSeason } from "@feat/league/storage/leagueStore";
import SeasonHomePage from "@feat/leagues/pages/SeasonHomePage";
import { leagueWayBack, rememberLeagueOpenedFrom } from "@feat/leagues/utils/leagueWayBack";
import { sendEvent } from "@shared/utils/analytics";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import type { SeasonRecord } from "@storage/types";
import { createTestDb } from "@test/helpers/db";

import LeaguesHubPage from "./index";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));
vi.mock("@storage/db", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

vi.mock("@feat/league/storage/leagueStore", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@feat/league/storage/leagueStore")>()),
  playNextSeason: vi.fn(),
}));

let db: BallgameDb;

const TEAMS = { owls: "Owls", suns: "Suns", kings: "Kings" };
type TeamKey = keyof typeof TEAMS;

/** What the store answers when it has started season 2. */
const NEXT = {
  id: "next",
  preset: "mini",
  seasonLength: "sprint",
  leagues: [{ teamIds: ["ct_owls", "ct_suns", "ct_kings"] }],
} as SeasonRecord;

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

const addGame = (
  season: string,
  gameDay: number,
  [away, a]: Side,
  [home, h]: Side,
  { line = true, id = `${season}_g${gameDay}` } = {},
) =>
  db.seasonGames.insert({
    id,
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
    vi.mocked(playNextSeason).mockReset();
    vi.mocked(sendEvent).mockClear();
    db = await createTestDb(getRxStorageMemory());
    vi.mocked(getDb).mockResolvedValue(db);
  });

  afterEach(async () => {
    cleanup();
    await db.close();
  });

  it("becomes the way back from a league, instead of home", async () => {
    rememberLeagueOpenedFrom("home");
    open();
    await screen.findByRole("heading", { name: "Leagues" });
    expect(leagueWayBack().to).toBe("/leagues");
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
    expect(card).toHaveTextContent("Tied at 1–0 with Reno Suns, and won on run differential.");
    expect(card).toHaveTextContent("You managed them all the way.");
  });

  it("says when the games between level teams decided it", async () => {
    await addSeason("a", { rulesetVersion: HEAD_TO_HEAD_RULESET });
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    await addGame("a", 1, ["owls", 0], ["kings", 9]);
    await addGame("a", 2, ["kings", 0], ["owls", 1]);
    await addGame("a", 3, ["kings", 0], ["suns", 9]);
    await addGame("a", 4, ["kings", 0], ["suns", 9]);
    open();
    expect(await screen.findByTestId("champion-card")).toHaveTextContent(
      "Tied at 2–1 with Reno Suns, and won on their games against each other.",
    );
    expect(await screen.findByText(/^Teams level on PCT are ordered/)).toBeVisible();
  });

  it("tells how the final went, apart from the regular season's numbers", async () => {
    await addSeason("a", {
      rulesetVersion: HEAD_TO_HEAD_RULESET,
      playoffFormat: FINAL_FORMAT,
      championTeamId: "a_suns",
      userCustomTeamId: "ct_owls",
    });
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    await addGame("a", 1, ["kings", 0], ["suns", 1]);
    for (const [i, home] of (["owls", "suns"] as const).entries()) {
      const away = home === "owls" ? "suns" : "owls";
      const runs = { suns: 12, owls: 0 };
      await addGame("a", 14 + i, [away, runs[away]], [home, runs[home]], {
        id: `a:final:${i + 1}`,
      });
    }
    await addHomer("a:final:1");
    const router = open();

    const card = await screen.findByTestId("champion-card");
    expect(card).toHaveTextContent("Reno Suns");
    expect(card).toHaveTextContent("1–1");
    expect(card).toHaveTextContent("Beat your team, Reno Owls, 2–0 in the final.");
    expect(card).not.toHaveTextContent(/came|ahead of|Tied/);
    expect(screen.queryByTestId("leader-hr")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Regular season" })).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Reno Owls Your team 1 0/ })).toBeInTheDocument();
    expect(screen.getByTestId("best-game-biggest-win")).toHaveTextContent(/The final, game \d/);

    fireEvent.click(within(screen.getByTestId("final-card")).getAllByRole("link")[0]);
    expect(router.state.location.state).toEqual({ openedFrom: "Leagues" });
  });

  it("links the leaders to their season, and admits which games kept no stats", async () => {
    await addSeason("a");
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    await addGame("a", 1, ["suns", 0], ["owls", 9], { line: false });
    await addHomer("a_g0");
    const router = open();

    const leader = await screen.findByTestId("leader-hr");
    expect(leader).toHaveTextContent("Home runs1Zion EllisOWL");
    expect(screen.getByText("1 older game isn’t in these numbers.")).toBeVisible();
    // The game without a line score was never played, so it is no game to remember.
    expect(screen.getByTestId("best-game-biggest-win")).toHaveTextContent("Won by 1");
    fireEvent.click(leader);
    expect(router.state.location.pathname).toBe("/leagues/a/teams/a_owls/players/p_zion");
    expect(router.state.location.state).toEqual({ openedFrom: "Leagues" });
  });

  it("hangs a banner for every champion, newest first", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", { createdAt: 2, championTeamId: "b_suns" });
    open();
    const banners = within(await screen.findByTestId("champion-banners"));
    await banners.findByRole("link", { name: "Season a: Reno Owls" });
    expect(banners.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/leagues/b",
      "/leagues/a",
    ]);
    expect(screen.queryByTestId("hub-past-seasons")).not.toBeInTheDocument();
  });

  it("lists the champions of its own league on a season's page", async () => {
    const line = { firstSeasonId: "a", number: 2 };
    await addSeason("a", { createdAt: 1 });
    await addSeason("other", { createdAt: 2 });
    await addSeason("b", { createdAt: 3, championTeamId: "b_suns", featureFlags: { line } });
    open("/leagues/a");
    const banners = within(await screen.findByTestId("champion-banners"));
    expect(banners.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/leagues/b",
      "/leagues/a",
    ]);
  });

  it("explains a tie that even run differential left open", async () => {
    await addSeason("a");
    await addGame("a", 0, ["kings", 0], ["owls", 1]);
    await addGame("a", 1, ["kings", 0], ["suns", 1]);
    open();
    expect(await screen.findByTestId("champion-card")).toHaveTextContent("so a draw decided it");
  });

  it("keeps earlier champions in view when the last season was abandoned", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", { createdAt: 2, status: "abandoned", championTeamId: null });
    open();
    expect(await screen.findByTestId("hub-view-champion")).toHaveTextContent("View season");
    expect(screen.queryByTestId("season-recap")).not.toBeInTheDocument();
    expect(await screen.findByRole("link", { name: "Season a: Reno Owls" })).toBeInTheDocument();
    expect(screen.getByTestId("hub-past-seasons")).toBeInTheDocument();
    // The league of the last season never finished one, so there is nothing to go on from.
    expect(screen.queryByTestId("next-champion-banner")).not.toBeInTheDocument();
  });

  it("crowns the stored champion, also when another team led the standings", async () => {
    await addSeason("a", { championTeamId: "a_kings" });
    await addGame("a", 0, ["kings", 0], ["owls", 6]);
    open();
    const card = await screen.findByTestId("champion-card");
    expect(within(card).getByRole("heading", { name: "Reno Kings" })).toBeInTheDocument();
    expect(card).not.toHaveTextContent(/ahead of|Tied/);
  });

  it("says so when a season kept no player stats at all", async () => {
    await addSeason("a");
    await addGame("a", 0, ["suns", 0], ["owls", 1], { line: false });
    open();
    expect(await screen.findByText(/^No player stats were saved/)).toBeVisible();
  });

  it("goes on with the same league, once, however often the button is pressed", async () => {
    await addSeason("a");
    let finish = (_: SeasonRecord) => {};
    vi.mocked(playNextSeason).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const router = open();
    const button = await screen.findByRole("button", { name: "Play season 2" });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toBeDisabled();
    await waitFor(() => expect(playNextSeason).toHaveBeenCalled());
    expect(playNextSeason).toHaveBeenCalledExactlyOnceWith("a");
    finish(NEXT);
    await waitFor(() => expect(router.state.location.pathname).toBe("/leagues/next"));
    expect(vi.mocked(sendEvent).mock.calls).toEqual([
      ["league_started", { teams: 3, games: expect.any(Number), managed: "no", how: "next" }],
    ]);
  });

  it("starts the next season from the empty banner, once", async () => {
    await addSeason("a");
    let finish = (_: SeasonRecord) => {};
    vi.mocked(playNextSeason).mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const router = open();
    const button = await screen.findByRole("button", { name: /^Who’s next\? Play season 2$/ });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveTextContent("Starting…");
    await waitFor(() => expect(playNextSeason).toHaveBeenCalled());
    expect(playNextSeason).toHaveBeenCalledExactlyOnceWith("a");
    finish(NEXT);
    await waitFor(() => expect(router.state.location.pathname).toBe("/leagues/next"));
  });

  it("says on the empty banner which league plays on when the banners are of several", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", { createdAt: 2, championTeamId: "b_suns" });
    vi.mocked(playNextSeason).mockRejectedValue(new Error("These teams were deleted: Owls."));
    open();
    const button = await screen.findByTestId("next-champion-banner");
    expect(button).toHaveTextContent("Season b · Season 2");
    fireEvent.click(button);
    expect(await screen.findByRole("alert")).toHaveTextContent("These teams were deleted: Owls.");
    expect(playNextSeason).toHaveBeenCalledExactlyOnceWith("b");
    expect(button).toBeEnabled();
  });

  it("says why the league can't go on", async () => {
    await addSeason("a");
    vi.mocked(playNextSeason).mockRejectedValue(new Error("These teams were deleted: Owls."));
    open();
    fireEvent.click(await screen.findByRole("button", { name: "Play season 2" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("These teams were deleted: Owls.");
    expect(screen.getByRole("button", { name: "Play season 2" })).toBeEnabled();
  });

  it.each(["/leagues", "/leagues/b"])(
    "says on %s that an abandoned season is over, and that its number starts over",
    async (path) => {
      await addSeason("a", { createdAt: 1 });
      await addSeason("b", {
        createdAt: 2,
        status: "abandoned",
        championTeamId: null,
        currentGameDay: 3,
        featureFlags: { line: { firstSeasonId: "a", number: 2 } },
      });
      open(path);
      const note = await screen.findByTestId("abandoned-season");
      expect(note).toHaveTextContent("You abandoned this season on day 4 of 14.");
      await waitFor(() =>
        expect(note).toHaveTextContent("“Start season 2 over” begins a new season 2 on day 1"),
      );
      expect(screen.getByTestId("play-next-season")).toHaveTextContent("Start season 2 over");
      expect(screen.queryByText(/Play season/)).not.toBeInTheDocument();
      expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
    },
  );

  it("offers no next season on an old season's page while its league plays the next", async () => {
    await addSeason("a", { createdAt: 1 });
    await addSeason("b", {
      createdAt: 2,
      status: "active",
      championTeamId: null,
      featureFlags: { line: { firstSeasonId: "a", number: 2 } },
    });
    open("/leagues/a");
    await screen.findByTestId("champion-card");
    expect(screen.queryByTestId("play-next-season")).not.toBeInTheDocument();
  });

  it("shows the same recap on the page of a finished season", async () => {
    await addSeason("a");
    await addGame("a", 0, ["suns", 0], ["owls", 1]);
    open("/leagues/a");
    expect(await screen.findByTestId("champion-card")).toHaveTextContent("Reno Owls");
    expect(screen.getByRole("table", { name: "Standings" })).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("lists only this league's champions on a finished season's page, from its second one on", async () => {
    await addSeason("one");
    await addSeason("two", {
      createdAt: 2,
      featureFlags: { line: { firstSeasonId: "one", number: 2 } },
    });
    await addSeason("other", { createdAt: 3 });

    open("/leagues/two");

    const section = await screen.findByRole("region", { name: "Champions of this league" });
    const banners = await within(section).findAllByRole("link");
    expect(banners.map((banner) => banner.getAttribute("href"))).toEqual([
      "/leagues/two",
      "/leagues/one",
    ]);
  });
});

describe("LeaguesHubPage while leagues play", () => {
  beforeEach(async () => {
    db = await createTestDb(getRxStorageMemory());
    vi.mocked(getDb).mockResolvedValue(db);
  });

  afterEach(async () => {
    cleanup();
    await db.close();
  });

  const RUNNING = {
    status: "active",
    championTeamId: null,
    completedAt: null,
    currentGameDay: 2,
  } as const;

  const addScheduled = (season: string, gameDay: number, away: TeamKey, home: TeamKey) =>
    db.seasonGames.insert({
      id: `${season}_s${gameDay}_${away}`,
      seasonId: season,
      gameDay,
      homeSeasonTeamId: `${season}_${home}`,
      awaySeasonTeamId: `${season}_${away}`,
      seriesId: "ser",
      status: "scheduled",
      derivedSeed: "x",
    });

  const cardOf = (name: string) => screen.findByRole("region", { name });

  it("shows every league in play, each with its own standings, next games and way in", async () => {
    await addSeason("a", { ...RUNNING, name: "Coast League", createdAt: 1 });
    await addGame("a", 0, ["suns", 0], ["owls", 6]);
    await addScheduled("a", 2, "kings", "suns");
    await addScheduled("a", 3, "owls", "suns");
    await addSeason("b", { ...RUNNING, name: "Hill League", createdAt: 2, currentGameDay: 0 });
    await addScheduled("b", 0, "owls", "kings");
    open();

    expect(await screen.findByRole("heading", { name: "In play now (2)" })).toBeInTheDocument();
    const cards = await screen.findAllByTestId("hub-continue-card");
    expect(cards.map((card) => within(card).getAllByRole("heading")[0].textContent)).toEqual([
      "Hill League",
      "Coast League",
    ]);

    const coast = await cardOf("Coast League");
    await waitFor(() => expect(coast).toHaveTextContent("Reno Owls lead at 1–0"));
    expect(coast).toHaveTextContent("Day 3 / 14");
    expect(within(coast).getByText("Up next").nextSibling?.childNodes).toHaveLength(1);
    expect(within(coast).getByRole("link", { name: "Continue Coast League" })).toHaveAttribute(
      "href",
      "/leagues/a",
    );
    const hill = await cardOf("Hill League");
    expect(hill).not.toHaveTextContent("Standings");
    expect(hill).toHaveTextContent("Day 1 / 14");
    expect(screen.getByTestId("hub-start-new-season")).toHaveTextContent("Start a new league");
  });

  it("says under the buttons what leagues don't have yet, once, also before the first league", async () => {
    const line = "Coming later: trades and injuries.";
    open();
    await screen.findByRole("heading", { name: "Who wins the pennant?" });
    expect(screen.getByRole("link", { name: "Start a league" })).toHaveAttribute(
      "href",
      "/leagues/new",
    );
    expect(screen.getByRole("link", { name: "Create a team" })).toHaveAttribute(
      "href",
      "/teams/new",
    );
    expect(screen.getByRole("link", { name: "Set up a season" })).toHaveAttribute(
      "href",
      "/leagues/new?mode=allAutogen",
    );
    const buttons = () => screen.getByRole("link", { name: /start a.* league/i });
    const isBelow = () =>
      buttons().compareDocumentPosition(screen.getByText(line)) ===
      Node.DOCUMENT_POSITION_FOLLOWING;
    expect(isBelow()).toBe(true);
    cleanup();

    await addSeason("a", { ...RUNNING, name: "Coast League" });
    await addScheduled("a", 2, "kings", "suns");
    await addSeason("b", { name: "Hill League" });
    open();
    await cardOf("Coast League");
    expect(screen.getAllByText(line)).toHaveLength(1);
    expect(isBelow()).toBe(true);
    expect(
      (await screen.findByRole("heading", { name: "Between seasons" })).compareDocumentPosition(
        screen.getByText(line),
      ),
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("puts the managed team first: its place, its next game and its row", async () => {
    await addSeason("a", { ...RUNNING, userCustomTeamId: "ct_suns" });
    await addGame("a", 0, ["suns", 0], ["owls", 6]);
    await addScheduled("a", 2, "kings", "owls");
    await addScheduled("a", 3, "owls", "suns");
    open();
    const card = await cardOf("Season a");
    await waitFor(() => expect(card).toHaveTextContent("Reno Suns: 3rd, 0–1"));
    expect(within(card).getByText("Your next game").nextSibling).toHaveTextContent(/OWL.*at.*SUN/);
  });

  it("lists leagues between seasons, but not one that is playing, and can go on with one", async () => {
    await addSeason("a", { name: "Coast League" });
    await addSeason("b", { name: "Hill League", createdAt: 2 });
    await addSeason("b2", {
      ...RUNNING,
      name: "Hill League 2",
      createdAt: 3,
      featureFlags: { line: { firstSeasonId: "b", number: 2 } },
    });
    vi.mocked(playNextSeason).mockResolvedValue({
      id: "a2",
      leagues: [],
    } as unknown as SeasonRecord);
    const router = open();
    const idle = await screen.findByRole("region", { name: "Between seasons" });
    expect(within(idle).getAllByRole("listitem")).toHaveLength(1);
    await waitFor(() => expect(idle).toHaveTextContent("Coast LeagueWon by Reno Owls"));
    fireEvent.click(await within(idle).findByRole("button", { name: /Play season 2/ }));
    await waitFor(() => expect(router.state.location.pathname).toBe("/leagues/a2"));
    expect(playNextSeason).toHaveBeenCalledWith("a");
  });

  it("looks back at the season that ended last, also when another one began later", async () => {
    await addSeason("older", { createdAt: 1, completedAt: 20 });
    await addSeason("newer", { createdAt: 2, completedAt: 10 });
    open();
    expect(await screen.findByTestId("champion-card")).toHaveTextContent("Season older champions");
  });

  it("says that a league between seasons gave up on its next one", async () => {
    await addSeason("a");
    await addSeason("a2", {
      createdAt: 2,
      status: "abandoned",
      championTeamId: null,
      featureFlags: { line: { firstSeasonId: "a", number: 2 } },
    });
    await addSeason("b", { ...RUNNING, createdAt: 3 });
    open();
    const idle = await screen.findByRole("region", { name: "Between seasons" });
    expect(idle).toHaveTextContent("You abandoned season 2. Starting over begins at day 1");
    expect(await within(idle).findByRole("button", { name: /^Start season 2 over/ })).toBeEnabled();
  });

  it("moves the focus to a notice once an abandoned league's card is gone", async () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.setAttribute("open", "");
    };
    HTMLDialogElement.prototype.close = function () {
      this.removeAttribute("open");
    };
    await addSeason("a", { ...RUNNING, name: "Coast League" });
    await addSeason("b", { ...RUNNING, name: "Hill League", createdAt: 2 });
    open();
    const coast = await cardOf("Coast League");
    fireEvent.click(within(coast).getByTestId("abandon-season-button"));
    const dialog = screen.getByRole("alertdialog", { name: "Abandon 'Coast League'?" });
    fireEvent.click(within(dialog).getByTestId("confirm-abandon-season"));
    const notice = await screen.findByText(/^You abandoned Coast League\./);
    await waitFor(() => expect(notice).toHaveFocus());
    expect(screen.getAllByTestId("hub-continue-card")).toHaveLength(1);
  });

  it("shows three leagues between seasons, and the others when asked", async () => {
    for (const [i, id] of ["a", "b", "c", "d"].entries()) await addSeason(id, { createdAt: i });
    await addSeason("e", { ...RUNNING, createdAt: 9 });
    open();
    const idle = await screen.findByRole("region", { name: "Between seasons" });
    expect(within(idle).getAllByRole("listitem")).toHaveLength(3);
    fireEvent.click(within(idle).getByRole("button", { name: "Show all 4 leagues" }));
    expect(within(idle).getAllByRole("listitem")).toHaveLength(4);
    expect(within(idle).getAllByRole("heading", { level: 3 })[3]).toHaveFocus();
  });

  it("shows how the open playoff series stand", async () => {
    await addSeason("a", {
      ...RUNNING,
      currentGameDay: 15,
      playoffFormat: FINAL_FORMAT,
      rulesetVersion: HEAD_TO_HEAD_RULESET,
    });
    await addGame("a", 0, ["suns", 0], ["owls", 6]);
    await addGame("a", 14, ["suns", 1], ["owls", 0], { id: "a:final:1" });
    open();
    const card = await cardOf("Season a");
    await waitFor(() => expect(card).toHaveTextContent("The final"));
    const playoffs = await within(card).findByText("Playoffs");
    expect(playoffs.nextSibling).toHaveTextContent("The finalOWLReno Owls0–SUNReno Suns1");
    expect(card).not.toHaveTextContent("Up next");
  });
});
