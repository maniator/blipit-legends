/** The final from the player's side, on the real pages and with really played games. */
import "fake-indexeddb/auto";

import * as React from "react";

import { FINAL_FORMAT, finalSeriesOf, HEAD_TO_HEAD_RULESET } from "@blipit/league";
import { makeLeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { settleActiveSeasons, settleSeason } from "@feat/league/utils/settleSeason";
import SeasonSchedulePage from "@feat/leagues/pages/SeasonSchedulePage";
import SeasonTeamPage from "@feat/leagues/pages/SeasonTeamPage";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { loadStarterChoices, setUpLeagueGame } from "@feat/leagues/utils/leagueGame";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary, makeRosterSnapshot } from "@test/helpers/league";

import SeasonHomePage from "./index";

vi.mock("@storage/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@storage/db")>();
  const mockedGetDb = vi.fn();
  return { ...actual, getDb: mockedGetDb };
});

const SEASON = "s_1";
const FINAL = [1, 2, 3].map((number) => `${SEASON}:final:${number}`);
/** Enough for a whole game on a busy computer. */
const GAME_MS = 20_000;
const TEAMS = ["Owls", "Foxes", "Crows", "Larks"];
/** The Owls finish first and the Foxes second. */
const LAST_DAY = 13;
const REGULAR_GAMES = [
  { gameDay: 11, home: "Owls", away: "Foxes" },
  { gameDay: 12, home: "Foxes", away: "Crows" },
  { gameDay: 12, home: "Owls", away: "Larks" },
  { gameDay: LAST_DAY, home: "Foxes", away: "Larks" },
];

let db: BallgameDb;
let store: ReturnType<typeof makeLeagueStore>;

const readSeason = async () =>
  (await db.seasons.findOne(SEASON).exec())!.toJSON() as unknown as SeasonRecord;
const readGames = () => store.getSeasonGames(SEASON);
const statusOf = async (id: string) => (await db.seasonGames.findOne(id).exec())?.status ?? null;

/** Ends a game with a result that was agreed beforehand. */
const winGame = async (id: string, winner: string) => {
  const game = (await db.seasonGames.findOne(id).exec())!;
  const homeWon = game.homeSeasonTeamId === winner;
  const [homeScore, awayScore] = homeWon ? [4, 2] : [2, 4];
  await applySeasonGameResult(db, id, makeGameSummary({ homeScore, awayScore }));
};

const startSeason = async (
  userTeam: string | null,
  playoffFormat: string | null = FINAL_FORMAT,
) => {
  await db.seasons.insert({
    id: SEASON,
    name: "Spring",
    status: "active",
    createdAt: 1,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [{ id: "lg", name: "League", teamIds: TEAMS, dhEnabled: true }],
    currentGameDay: 11,
    rulesetVersion: HEAD_TO_HEAD_RULESET,
    playoffFormat,
    userCustomTeamId: userTeam && `ct_${userTeam}`,
  });
  await db.seasonTeams.bulkInsert(
    TEAMS.map((name) => ({
      id: name,
      seasonId: SEASON,
      leagueId: "lg",
      customTeamId: `ct_${name}`,
      rosterSnapshot: makeRosterSnapshot(name),
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
  await db.seasonPlayerState.bulkInsert(
    TEAMS.flatMap((name) =>
      makeRosterSnapshot(name).pitchers.map(({ id }) => ({
        id: `${SEASON}:${name}:${id}`,
        seasonId: SEASON,
        seasonTeamId: name,
        playerId: id,
        pitcherDaysRest: 3,
        pitcherAvailability: 1,
        pitcherStartsThisSeason: 0,
      })),
    ),
  );
  await db.seasonGames.bulkInsert(
    REGULAR_GAMES.map(
      ({ gameDay, home, away }, i): SeasonGameRecord => ({
        id: `sg_${i}`,
        seasonId: SEASON,
        gameDay,
        homeSeasonTeamId: home,
        awaySeasonTeamId: away,
        seriesId: `ser_${i}`,
        status: "scheduled",
        boxscore: null,
        derivedSeed: `seed${i}`,
        completedAt: null,
        claimedBy: null,
      }),
    ),
  );
};

const playRegularSeason = async () => {
  for (const [i, { home }] of REGULAR_GAMES.entries()) await winGame(`sg_${i}`, home);
};

const openPage = (path = `/leagues/${SEASON}`) => {
  const router = createMemoryRouter(
    [
      { path: "/leagues/:seasonId", element: <SeasonHomePage /> },
      { path: "/leagues/:seasonId/schedule", element: <SeasonSchedulePage /> },
      { path: "/leagues/:seasonId/teams/:seasonTeamId", element: <SeasonTeamPage /> },
      { path: "*", element: <div data-testid="elsewhere" /> },
    ],
    { initialEntries: [path] },
  );
  render(<RouterProvider router={router} />);
  return router;
};

beforeEach(async () => {
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  store = makeLeagueStore(() => Promise.resolve(db));
});

afterEach(async () => {
  await db.close();
});

describe("the final of a season", () => {
  it("is simulated game by game, and its winner is the champion", async () => {
    await startSeason(null);
    await playRegularSeason();
    expect(await readSeason()).toMatchObject({ status: "active", currentGameDay: LAST_DAY + 1 });

    openPage();
    let card = within(await screen.findByTestId("final-card"));
    expect(card.getByRole("status")).toHaveTextContent("Owls against Foxes.");
    expect(screen.getByText("The final", { selector: "p" })).toBeInTheDocument();
    expect(screen.queryByTestId("simulate-day-button")).not.toBeInTheDocument();
    expect(card.queryByTestId("play-final-game")).not.toBeInTheDocument();

    for (let played = 1; (await readSeason()).status === "active"; played++) {
      expect(played).toBeLessThanOrEqual(3);
      fireEvent.click(await card.findByTestId("simulate-final-game"));
      await waitFor(async () => expect(await statusOf(FINAL[played - 1])).toBe("completed"), {
        timeout: GAME_MS,
      });
      // The last game brings the look back on the season, with a card of its own.
      await screen.findByRole("link", { name: new RegExp(`^Game ${played}:`) });
    }

    const { championTeamId } = await readSeason();
    const series = finalSeriesOf(await readGames())!;
    expect(championTeamId).toBe(series.winner);
    expect(series.wins[championTeamId!]).toBe(2);
    const champion = await screen.findByTestId("champion-card");
    expect(champion).toHaveTextContent(new RegExp(`Beat (Owls|Foxes) 2–[01] in the final\\.`));
    expect(within(champion).getByRole("heading", { name: championTeamId! })).toHaveFocus();
    card = within(screen.getByTestId("final-card"));
    await waitFor(() =>
      expect(card.getByRole("status")).toHaveTextContent(`${championTeamId} won it 2–`),
    );
    const mvp = await card.findByTestId("final-mvp");
    expect(within(mvp).getByRole("link")).toHaveTextContent(championTeamId!);
    expect(card.queryByTestId("simulate-final-game")).not.toBeInTheDocument();
  }, 90_000);

  it("adds the third game only when each team has won one", async () => {
    await startSeason(null);
    await playRegularSeason();
    await winGame(FINAL[0], "Owls");
    expect(await statusOf(FINAL[2])).toBeNull();
    await winGame(FINAL[1], "Foxes");
    expect(await statusOf(FINAL[2])).toBe("scheduled");
    openPage();
    expect(await screen.findByText(/Tied 1–1\. The next game decides the title/)).toBeVisible();

    await winGame(FINAL[2], "Foxes");
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: "Foxes" });
  });

  it("can be played by the player's team", async () => {
    await startSeason("Foxes");
    await playRegularSeason();
    const next = await store.advanceSeason({ seasonId: SEASON, userSeasonTeamId: "Foxes" });
    expect(next).toMatchObject({ nextGameId: FINAL[0], gamesSimulated: 0, seasonComplete: false });

    const router = openPage();
    fireEvent.click(await screen.findByTestId("play-final-game"));
    expect(router.state.location).toMatchObject({
      pathname: `/game/league/${encodeURIComponent(FINAL[0])}`,
      state: { choice: "manage" },
    });
  });

  it("is never skipped when the player's team isn't in it", async () => {
    await startSeason("Larks");
    await playRegularSeason();
    const next = await store.advanceSeason({ seasonId: SEASON, userSeasonTeamId: "Larks" });
    expect(next).toEqual({ nextGameId: null, gamesSimulated: 0, seasonComplete: false });
    expect(await statusOf(FINAL[0])).toBe("scheduled");

    openPage();
    expect(await screen.findByText(/Your Larks missed the final/)).toBeInTheDocument();
    expect(screen.getByRole("row", { name: /Larks Your team/ })).toBeInTheDocument();
  });

  it("is only simulated for the player's team after asking, and focus goes to the result", async () => {
    await startSeason("Foxes");
    await playRegularSeason();
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    openPage();
    fireEvent.click(await screen.findByTestId("simulate-final-game"));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^Simulate game 1 of the final/));
    expect(await statusOf(FINAL[0])).toBe("scheduled");

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByTestId("simulate-final-game"));
    const result = await screen.findByRole("link", { name: /^Game 1:/ }, { timeout: GAME_MS });
    await waitFor(() => expect(result).toHaveFocus());
    vi.unstubAllGlobals();
  }, 90_000);

  it("is added by Advance Season when the app was closed before that happened", async () => {
    await startSeason("Foxes");
    await playRegularSeason();
    await db.seasonGames.find({ selector: { gameDay: { $gt: LAST_DAY } } }).remove();
    const next = await store.advanceSeason({ seasonId: SEASON, userSeasonTeamId: "Foxes" });
    expect(next.nextGameId).toBe(FINAL[0]);
  });

  it("is where playing to the end stops, for every season", async () => {
    await startSeason("Foxes");
    await store.playAhead({ seasonId: SEASON });
    expect(await readSeason()).toMatchObject({ status: "active", currentGameDay: LAST_DAY + 1 });
    expect(await statusOf(FINAL[0])).toBe("scheduled");
    expect(await store.playAhead({ seasonId: SEASON })).toEqual({ gamesSimulated: 0 });
  });

  it("starts the pitcher the player chose, unless that one is tired", async () => {
    await startSeason("Foxes");
    await playRegularSeason();
    await db.seasonPlayerState
      .findOne(`${SEASON}:Foxes:Foxes_sp1`)
      .patch({ pitcherAvailability: 0.2, pitcherDaysRest: 1, pitcherStartsThisSeason: 1 });
    await db.seasonPlayerState.findOne(`${SEASON}:Foxes:Foxes_sp2`).patch({
      pitcherAvailability: 1,
    });
    expect(await loadStarterChoices(db, FINAL[0])).toEqual([
      {
        id: "Foxes_sp1",
        name: "Foxes sp1",
        daysSincePitching: 2,
        readyIn: 2,
        season: null,
        isRested: false,
        isNext: false,
      },
      expect.objectContaining({ id: "Foxes_sp2", readyIn: 0, isRested: true, isNext: true }),
    ]);
    const startersWith = async (starterId: string | null) =>
      (await setUpLeagueGame(db, FINAL[0], { managedTeam: 0, starterId })).playerOverrides
        .startingPitcherIdx;
    const [foxes, owls] = (await startersWith(null))!;
    expect(foxes).toBe(1);
    expect(await startersWith("Foxes_sp1")).toEqual([1, owls]);

    await db.seasonPlayerState.findOne(`${SEASON}:Foxes:Foxes_sp1`).patch({
      pitcherAvailability: 1,
    });
    expect(await startersWith("Foxes_sp1")).toEqual([0, owls]);
  });

  it("has its own headings and doesn't change a team's record", async () => {
    await startSeason(null);
    await playRegularSeason();
    await winGame(FINAL[0], "Foxes");
    expect((await db.seasonTeams.findOne("Foxes").exec())?.wins).toBe(2);

    const router = openPage(`/leagues/${SEASON}/teams/Foxes`);
    expect(await screen.findByText("2–1")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Final 1" })).toBeInTheDocument();
    await router.navigate(`/leagues/${SEASON}/schedule`);
    expect(await screen.findByRole("heading", { name: "The final, game 2" })).toBeInTheDocument();
  });

  it("isn't added to a season that started without one", async () => {
    await startSeason(null, null);
    await playRegularSeason();
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: "Owls" });
    expect(await readGames()).toHaveLength(REGULAR_GAMES.length);
  });

  it("goes on when an older version of the app ended the season without it", async () => {
    await startSeason(null);
    await playRegularSeason();
    const endTooEarly = async () =>
      (await db.seasons.findOne(SEASON).exec())!.patch({
        status: "complete",
        completedAt: 5,
        championTeamId: "Owls",
      });

    await endTooEarly();
    await db.seasonGames.find({ selector: { gameDay: { $gt: LAST_DAY } } }).remove();
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "active", championTeamId: null });

    await winGame(FINAL[0], "Foxes");
    await winGame(FINAL[1], "Foxes");
    await endTooEarly();
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: "Foxes" });
  });

  it("doesn't reopen a season while another is played, or one without its games", async () => {
    await startSeason(null);
    await playRegularSeason();
    const season = await readSeason();
    await db.seasons.findOne(SEASON).patch({ status: "complete", championTeamId: "Owls" });
    await db.seasons.insert({ ...season, id: "s_0", createdAt: 0, status: "active" });
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "complete" });

    await db.seasons.findOne("s_0").patch({ status: "abandoned" });
    await db.seasonGames.find({ selector: { seasonId: SEASON } }).remove();
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "complete" });
  });

  it("gets no extra games from settling twice", async () => {
    await startSeason(null);
    await playRegularSeason();
    await settleSeason(db, SEASON);
    expect(await readGames()).toHaveLength(REGULAR_GAMES.length + 2);
  });
});
