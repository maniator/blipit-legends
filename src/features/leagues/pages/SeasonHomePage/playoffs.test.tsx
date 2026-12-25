/** The playoffs from the player's side, on the real pages and with really played games. */
import "fake-indexeddb/auto";

import * as React from "react";

import {
  deriveScheduledGameSeed,
  FINAL_FORMAT,
  finalSeriesOf,
  FOUR_TEAM_FORMAT,
  HEAD_TO_HEAD_RULESET,
} from "@blipit/league";
import { makeLeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { patchStored } from "@feat/league/utils/seasonLock";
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
    expect(card.queryByTestId("play-playoff-game")).not.toBeInTheDocument();

    for (let played = 1; (await readSeason()).status === "active"; played++) {
      expect(played).toBeLessThanOrEqual(3);
      fireEvent.click(await card.findByTestId("simulate-playoff-game"));
      await waitFor(async () => expect(await statusOf(FINAL[played - 1])).toBe("completed"), {
        timeout: GAME_MS,
      });
      // The last game brings the look back on the season, with a card of its own.
      await screen.findByRole("link", { name: new RegExp(`^Game ${played}:`) });
    }

    const { championTeamId } = await readSeason();
    const series = finalSeriesOf(await readGames(), { playoffFormat: FINAL_FORMAT })!;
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
    expect(card.queryByTestId("simulate-playoff-game")).not.toBeInTheDocument();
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
    fireEvent.click(await screen.findByTestId("play-playoff-game"));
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
    fireEvent.click(await screen.findByTestId("simulate-playoff-game"));
    expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/^Simulate game 1 of the final/));
    expect(await statusOf(FINAL[0])).toBe("scheduled");

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByTestId("simulate-playoff-game"));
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

  it("goes on next to a league with other teams, and not when its own teams play elsewhere", async () => {
    await startSeason(null);
    await playRegularSeason();
    const season = await readSeason();
    const endTooEarly = () =>
      db.seasons
        .findOne(SEASON)
        .patch({ status: "complete", completedAt: 5, championTeamId: "Owls" });
    const other = (id: string, teamIds: string[]) => ({
      ...season,
      id,
      status: "active" as const,
      createdAt: 9,
      leagues: [{ ...season.leagues[0], teamIds }],
    });
    await endTooEarly();
    const usedTeam = season.leagues[0].teamIds[0];
    await db.seasons.insert(other("s_same_team", ["ct_x", usedTeam]));
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: "Owls" });

    await db.seasons.findOne("s_same_team").patch({ status: "abandoned" });
    await db.seasons.insert(other("s_other_teams", ["ct_x", "ct_y"]));
    await settleActiveSeasons(db);
    expect(await readSeason()).toMatchObject({ status: "active", championTeamId: null });
  });

  it("gets no extra games from settling twice", async () => {
    await startSeason(null);
    await playRegularSeason();
    await settleSeason(db, SEASON);
    expect(await readGames()).toHaveLength(REGULAR_GAMES.length + 2);
  });

  it("has random seeds, all drawn and stored when it starts", async () => {
    await startSeason(null);
    const storedSeeds = async () =>
      (await readSeason()).featureFlags?.playoffSeeds as Record<string, string> | undefined;
    const seedOf = async (id: string) => (await db.seasonGames.findOne(id).exec())?.derivedSeed;
    await winGame("sg_0", REGULAR_GAMES[0].home);
    expect(await storedSeeds()).toBeUndefined();

    await playRegularSeason();
    const seeds = (await storedSeeds())!;
    // The third game has one too, although it may never be played.
    expect(Object.keys(seeds)).toEqual(["final:1", "final:2", "final:3"]);
    expect(new Set(Object.values(seeds)).size).toBe(3);
    for (const seed of Object.values(seeds)) expect(seed).toMatch(/^[0-9a-z]{1,7}$/);
    expect(await Promise.all(FINAL.slice(0, 2).map(seedOf))).toEqual([
      seeds["final:1"],
      seeds["final:2"],
    ]);

    await winGame(FINAL[0], "Owls");
    await winGame(FINAL[1], "Foxes");
    expect(await seedOf(FINAL[2])).toBe(seeds["final:3"]);
    expect(await storedSeeds()).toEqual(seeds);
    // The games of the season kept the seeds they had.
    expect(await seedOf("sg_0")).toBe("seed0");
  });

  it("goes on with the seeds it has when it began in an older version of the app", async () => {
    await startSeason(null);
    await playRegularSeason();
    // As that version left it: two games of the final, and no seeds stored with the season.
    await patchStored((await db.seasons.findOne(SEASON).exec())!, { featureFlags: {} });
    for (const id of FINAL.slice(0, 2)) {
      await patchStored((await db.seasonGames.findOne(id).exec())!, { derivedSeed: `old ${id}` });
    }

    await winGame(FINAL[0], "Owls");
    await winGame(FINAL[1], "Foxes");
    expect((await readSeason()).featureFlags).toEqual({});
    const seeds = new Map((await readGames()).map((game) => [game.id, game.derivedSeed]));
    expect(FINAL.slice(0, 2).map((id) => seeds.get(id))).toEqual(
      FINAL.slice(0, 2).map((id) => `old ${id}`),
    );
    // The third game gets the seed that version would have given it.
    expect(seeds.get(FINAL[2])).toBe(
      deriveScheduledGameSeed({
        seasonId: SEASON,
        seasonRoundIdx: LAST_DAY + 3,
        gameInSeriesIdx: 2,
        homeCustomTeamId: "ct_Owls",
        awayCustomTeamId: "ct_Foxes",
      }),
    );
    expect(REGULAR_GAMES.map((_, i) => seeds.get(`sg_${i}`))).toEqual(
      REGULAR_GAMES.map((_, i) => `seed${i}`),
    );
  });

  it("uses the seeds that were stored before the app was closed", async () => {
    await startSeason(null);
    const playoffSeeds = { "final:1": "a1", "final:2": "a2", "final:3": "a3" };
    await (await db.seasons.findOne(SEASON).exec())!.patch({ featureFlags: { playoffSeeds } });
    await playRegularSeason();
    expect((await readSeason()).featureFlags).toEqual({ playoffSeeds });
    const games = await readGames();
    expect(FINAL.slice(0, 2).map((id) => games.find((g) => g.id === id)?.derivedSeed)).toEqual([
      "a1",
      "a2",
    ]);
  });
});

describe("a four-team playoff", () => {
  const gameId = (round: string, number: number) => `${SEASON}:${round}:${number}`;
  /** Semifinal 1 is Owls against Larks, and semifinal 2 is Foxes against Crows. */
  const startPlayoffs = async (userTeam: string | null) => {
    await startSeason(userTeam, FOUR_TEAM_FORMAT);
    await playRegularSeason();
  };
  /** Each semifinal ends in two games. */
  const playSemifinals = async (winners: { semi1: string; semi2: string }) => {
    for (const number of [1, 2]) {
      await winGame(gameId("semi1", number), winners.semi1);
      await winGame(gameId("semi2", number), winners.semi2);
    }
  };
  const bracket = async () => within(await screen.findByTestId("playoff-bracket"));
  const cardsInOrder = () =>
    screen.getAllByTestId(/^(semi1|semi2|final)-card$/).map(({ dataset }) => dataset.testid);

  it("shows who plays whom, with the player's own semifinal first", async () => {
    await startPlayoffs("Foxes");
    openPage();
    const box = await bracket();
    expect(box.getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual([
      expect.stringMatching(/1.*Owls0 won$/),
      expect.stringMatching(/4.*Larks0 won$/),
      expect.stringMatching(/2.*Foxes \(you\)0 won$/),
      expect.stringMatching(/3.*Crows0 won$/),
      "Winner of semifinal 1",
      "Winner of semifinal 2",
    ]);
    expect(cardsInOrder()).toEqual(["semi2-card", "semi1-card"]);
    expect(screen.getByText("The playoffs", { selector: "p" })).toBeInTheDocument();
    const own = within(screen.getByTestId("semi2-card"));
    expect(own.getByTestId("play-playoff-game")).toBeInTheDocument();
    const other = within(screen.getByTestId("semi1-card"));
    expect(other.queryByTestId("play-playoff-game")).not.toBeInTheDocument();
  });

  it("plays the day's other game with one tap before the next game of a series", async () => {
    await startPlayoffs("Foxes");
    await winGame(gameId("semi2", 1), "Foxes");
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    openPage();
    const own = within(await screen.findByTestId("semi2-card"));
    expect(await own.findByText(/after the other playoff games of today/)).toBeInTheDocument();
    expect(own.queryByTestId("play-playoff-game")).not.toBeInTheDocument();

    const other = within(screen.getByTestId("semi1-card"));
    fireEvent.click(other.getByTestId("simulate-playoff-game"));
    expect(
      await own.findByTestId("play-playoff-game", {}, { timeout: GAME_MS }),
    ).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    expect(await statusOf(gameId("semi1", 1))).toBe("completed");

    fireEvent.click(own.getByTestId("simulate-playoff-game"));
    expect(confirm).toHaveBeenCalledWith(
      expect.stringMatching(/^Simulate game 2 of your semifinal/),
    );
    await waitFor(async () => expect(await statusOf(gameId("semi2", 2))).toBe("completed"), {
      timeout: GAME_MS,
    });
    vi.unstubAllGlobals();
  }, 90_000);

  it("ends in a best of five, and keeps its bracket", async () => {
    await startPlayoffs("Foxes");
    await playSemifinals({ semi1: "Larks", semi2: "Foxes" });
    // Second place is the higher of the two.
    expect((await db.seasonGames.findOne(gameId("final", 1)).exec())?.homeSeasonTeamId).toBe(
      "Foxes",
    );
    openPage();
    await screen.findByTestId("final-card");
    expect(cardsInOrder()[0]).toBe("final-card");

    await winGame(gameId("final", 1), "Foxes");
    await winGame(gameId("final", 2), "Foxes");
    expect(await readSeason()).toMatchObject({ status: "active" });
    await winGame(gameId("final", 3), "Foxes");
    expect(await readSeason()).toMatchObject({ status: "complete", championTeamId: "Foxes" });

    // The page of a finished season keeps them all.
    expect(await screen.findByText("Foxes won it 3–0.")).toBeInTheDocument();
    expect(screen.getByTestId("champion-card")).toHaveTextContent(/3–0 in the final/);
    expect((await bracket()).getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getAllByRole("link", { name: /^Game \d:/ })).toHaveLength(7);
    expect(screen.queryByTestId("simulate-playoff-game")).not.toBeInTheDocument();
  });

  it("still offers a game when the stored day lags behind the results", async () => {
    await startPlayoffs("Foxes");
    await db.seasons.findOne(SEASON).patch({ currentGameDay: LAST_DAY });
    openPage();
    const own = within(await screen.findByTestId("semi2-card"));
    expect(own.getByRole("button", { name: /^Simulate: Semifinal 2, game 1, / })).toBeEnabled();
  });

  it("gives the pitchers of a team that swept its semifinal their day off", async () => {
    await startPlayoffs(null);
    const restOf = async (team: string) =>
      (await db.seasonPlayerState.find({ selector: { seasonTeamId: team } }).exec()).map(
        ({ playerId, pitcherDaysRest }) => [playerId, pitcherDaysRest] as const,
      );
    const pitchToday = async (id: string, winner: string) => {
      const game = (await db.seasonGames.findOne(id).exec())!;
      const pitcherRest = Object.fromEntries(
        await Promise.all(
          [game.homeSeasonTeamId, game.awaySeasonTeamId].map(async (team) => [
            team,
            (await restOf(team)).map(([playerId]) => ({
              id: `${SEASON}:${team}:${playerId}`,
              pitcherDaysRest: 0,
              pitcherAvailability: 0.1,
              pitcherStartsThisSeason: 1,
            })),
          ]),
        ),
      );
      await winGame(id, winner);
      const played = (await db.seasonGames.findOne(id).exec())!;
      await played.patch({ boxscore: { ...played.boxscore, pitcherRest } });
      await settleSeason(db, SEASON);
    };

    await winGame(gameId("semi1", 1), "Owls");
    await winGame(gameId("semi2", 1), "Foxes");
    await pitchToday(gameId("semi1", 2), "Owls");
    await winGame(gameId("semi2", 2), "Crows");
    // Nobody knows yet when the final starts.
    expect((await restOf("Owls")).every(([, days]) => days === 0)).toBe(true);
    await pitchToday(gameId("semi2", 3), "Foxes");
    expect((await restOf("Owls")).every(([, days]) => days === 1)).toBe(true);
    expect((await restOf("Foxes")).every(([, days]) => days === 0)).toBe(true);
    // Settling again adds nothing.
    await settleSeason(db, SEASON);
    expect((await restOf("Owls")).every(([, days]) => days === 1)).toBe(true);
  });

  it("isn't begun by a second tab that simulates the last regular day too", async () => {
    await startPlayoffs(null);
    expect(await store.simulateNextDay(SEASON)).toEqual({
      gamesSimulated: 0,
      seasonComplete: false,
    });
    expect(await statusOf(gameId("semi1", 1))).toBe("scheduled");
  });

  it("simulates all the games left once the player's team is out", async () => {
    vi.stubGlobal("confirm", () => true);
    await startPlayoffs("Crows");
    openPage();
    await screen.findByTestId("semi2-card");
    expect(screen.queryByTestId("simulate-rest-button")).not.toBeInTheDocument();
    await winGame(gameId("semi1", 1), "Owls");
    await winGame(gameId("semi2", 1), "Foxes");
    await winGame(gameId("semi1", 2), "Owls");
    await winGame(gameId("semi2", 2), "Foxes");

    fireEvent.click(await screen.findByTestId("simulate-rest-button"));
    const card = await screen.findByTestId("champion-card", undefined, { timeout: 20_000 });
    expect(card).toHaveTextContent(/and lost 0–2 to Foxes in the semifinal\./);
    expect(await readSeason()).toMatchObject({ status: "complete" });
    vi.unstubAllGlobals();
  });

  it("shows during the season who would go on", async () => {
    await startSeason(null, FOUR_TEAM_FORMAT);
    openPage();
    expect(await screen.findByText("The top four reach the playoffs.")).toBeInTheDocument();
  });

  it("tells the player when their team waits for the final, or is out", async () => {
    await startPlayoffs("Foxes");
    await winGame(gameId("semi1", 1), "Owls");
    await winGame(gameId("semi2", 1), "Foxes");
    await winGame(gameId("semi1", 2), "Larks");
    await winGame(gameId("semi2", 2), "Foxes");
    openPage();
    expect(await screen.findByText(/Your Foxes are in the final\. It starts/)).toBeInTheDocument();
    expect((await bracket()).getAllByText(/Foxes/).length).toBeGreaterThan(1);

    await db.seasons.findOne(SEASON).patch({ userCustomTeamId: "ct_Crows" });
    expect(await screen.findByText(/Your Crows lost their semifinal\. Watch/)).toBeInTheDocument();
  });

  it("names its games on the schedule and the team's page", async () => {
    await startPlayoffs(null);
    await winGame(gameId("semi1", 1), "Owls");
    const router = openPage(`/leagues/${SEASON}/schedule`);
    expect(await screen.findByRole("heading", { name: "Semifinals, game 1" })).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { name: "Semifinals, game 2" })).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Go to the playoffs" })).toBeInTheDocument();
    await router.navigate(`/leagues/${SEASON}/teams/Owls`);
    expect(await screen.findByRole("cell", { name: "Semi 1" })).toBeInTheDocument();
  });
});
