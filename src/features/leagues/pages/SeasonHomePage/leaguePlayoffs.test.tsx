/** The playoffs of a season with two leagues, on the real page and with really played games. */
import "fake-indexeddb/auto";

import * as React from "react";

import { drawDivisions, HEAD_TO_HEAD_RULESET, TWO_LEAGUE_FORMAT } from "@blipit/league";
import { makeLeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type BallgameDb, getDb } from "@storage/db";
import { createTestDb } from "@test/helpers/db";
import { makeGameSummary, makeRosterSnapshot } from "@test/helpers/league";

import SeasonHomePage from "./index";

vi.mock("@storage/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@storage/db")>();
  const mockedGetDb = vi.fn();
  return { ...actual, getDb: mockedGetDb };
});

// In a real browser the page shows a result before the next game starts.
let isSlow = false;
vi.mock("@feat/league/utils/settleSeason", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@feat/league/utils/settleSeason")>();
  return {
    ...actual,
    settleSeason: async (...args: Parameters<typeof actual.settleSeason>) => {
      const settled = await actual.settleSeason(...args);
      if (isSlow) await new Promise((resolve) => setTimeout(resolve, 80));
      return settled;
    },
  };
});

const SEASON = "s_1";
const IDS = Array.from({ length: 16 }, (_, i) => `t${i}`);
const { leagues, divisions } = drawDivisions(IDS, { masterSeed: "s", dhEnabled: true });
/** In each division the first team wins the most games, then the second. */
const [eastNorth, eastSouth] = divisions.map(({ teamIds }) => teamIds);

let db: BallgameDb;
let store: ReturnType<typeof makeLeagueStore>;

const winGame = async (id: string, winner: string) => {
  const game = (await db.seasonGames.findOne(id).exec())!;
  const homeWon = game.homeSeasonTeamId === winner;
  const [homeScore, awayScore] = homeWon ? [4, 2] : [2, 4];
  await applySeasonGameResult(db, id, makeGameSummary({ homeScore, awayScore }));
};

const statusOf = async (round: string, number: number) =>
  (await db.seasonGames.findOne(`${SEASON}:${round}:${number}`).exec())?.status;

/** The regular season is one game short of its end. */
const LAST_GAME = "sg_last";
const startSeason = async (userTeam: string | null) => {
  await db.seasons.insert({
    id: SEASON,
    name: "Spring",
    status: "active",
    createdAt: 1,
    preset: "standard",
    seasonLength: "standard",
    masterSeed: "seed",
    leagues,
    featureFlags: { divisions },
    currentGameDay: 59,
    rulesetVersion: HEAD_TO_HEAD_RULESET,
    playoffFormat: TWO_LEAGUE_FORMAT,
    userCustomTeamId: userTeam,
  });
  await db.seasonTeams.bulkInsert(
    IDS.map((id) => ({
      id,
      seasonId: SEASON,
      leagueId: leagues.find(({ teamIds }) => teamIds.includes(id))!.id,
      customTeamId: id,
      rosterSnapshot: makeRosterSnapshot(id),
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
  const pairs = divisions.flatMap(({ teamIds: [a, b, c, d] }) => [
    [a, b],
    [a, c],
    [a, d],
    [b, c],
    [b, d],
    [c, d],
  ]);
  await db.seasonGames.bulkInsert(
    pairs.map(
      ([home, away], i): SeasonGameRecord => ({
        id: i === pairs.length - 1 ? LAST_GAME : `sg_${i}`,
        seasonId: SEASON,
        gameDay: i === pairs.length - 1 ? 59 : i,
        homeSeasonTeamId: home,
        awaySeasonTeamId: away,
        seriesId: `ser_${i}`,
        status: i === pairs.length - 1 ? "scheduled" : "completed",
        boxscore: i === pairs.length - 1 ? null : { homeScore: 3, awayScore: 1 },
        derivedSeed: `seed${i}`,
        completedAt: null,
        claimedBy: null,
      }),
    ),
  );
};

const openPage = () =>
  render(
    <RouterProvider
      router={createMemoryRouter([{ path: "/leagues/:seasonId", element: <SeasonHomePage /> }], {
        initialEntries: [`/leagues/${SEASON}`],
      })}
    />,
  );

beforeEach(async () => {
  isSlow = false;
  db = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(db);
  store = makeLeagueStore(() => Promise.resolve(db));
});

afterEach(async () => {
  await db.close();
});

it("marks the teams in a playoff place, two from each division here", async () => {
  await startSeason(null);
  openPage();
  expect(await screen.findByText(/^Marked teams are in a playoff place/)).toBeInTheDocument();
  const seeds = screen.getAllByText(/in a playoff place, seed$/);
  expect(seeds.map((el) => el.parentElement!.textContent!.slice(-1)).sort()).toEqual([
    ..."11223344",
  ]);
});

it("explains the places before the first result, when nobody is marked", async () => {
  await startSeason(null);
  await db.seasonGames
    .find()
    .exec()
    .then((docs) =>
      Promise.all(docs.map((doc) => doc.patch({ status: "scheduled", boxscore: null }))),
    );
  openPage();
  expect(
    await screen.findByText(
      "The winner of each division and the next two teams of each league reach the playoffs.",
    ),
  ).toBeInTheDocument();
  expect(screen.queryByText(/in a playoff place/)).not.toBeInTheDocument();
});

it("plays both leagues, and stops at the player's own games", async () => {
  await startSeason(eastNorth[0]);
  await winGame(LAST_GAME, divisions[3].teamIds[2]);
  // Players can name their leagues.
  await (await db.seasons.findOne(SEASON).exec())!.patch({
    leagues: [leagues[0], { ...leagues[1], name: "The Big Show" }],
  });
  openPage();

  const bracket = within(await screen.findByTestId("playoff-bracket"));
  expect(bracket.getAllByRole("heading").map(({ textContent }) => textContent)).toEqual([
    "East League",
    "Semifinal 1",
    "Semifinal 2",
    "League final",
    "The Big Show",
    "Semifinal 1",
    "Semifinal 2",
    "League final",
    "For the title",
    "The final",
  ]);
  expect(bracket.getByText("Winner of the Big Show")).toBeInTheDocument();

  expect(screen.getByRole("heading", { name: "The Big Show semifinal 1" })).toBeInTheDocument();

  // The player's own series comes first.
  const own = screen.getByTestId("east-semi1-card");
  expect(
    own.compareDocumentPosition(screen.getByTestId("playoffs-card")) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(within(own).getByText(/are seeded higher and host games 1 and 3/)).toBeInTheDocument();

  // One tap plays the three other games of the day, although the page changes in between.
  isSlow = true;
  const others = screen.getByRole("button", { name: /^Simulate the others/ });
  others.focus();
  fireEvent.click(others);
  await waitFor(
    async () => {
      expect(await statusOf("east-semi2", 1)).toBe("completed");
      expect(await statusOf("west-semi1", 1)).toBe("completed");
      expect(await statusOf("west-semi2", 1)).toBe("completed");
    },
    { timeout: 20_000 },
  );
  await waitFor(() => expect(others).not.toBeInTheDocument());
  await waitFor(() => expect(screen.getByRole("heading", { name: "The playoffs" })).toHaveFocus());
  expect(await statusOf("east-semi1", 1)).toBe("scheduled");
  expect(await statusOf("west-semi1", 2)).toBe("scheduled");
}, 40_000);

it("plays one day of the playoffs for someone who only watches", async () => {
  await startSeason(null);
  await winGame(LAST_GAME, divisions[3].teamIds[2]);
  openPage();
  fireEvent.click(await screen.findByRole("button", { name: "Simulate today's games" }));
  await waitFor(
    async () => {
      for (const league of ["east", "west"]) {
        expect(await statusOf(`${league}-semi1`, 1)).toBe("completed");
        expect(await statusOf(`${league}-semi2`, 1)).toBe("completed");
      }
    },
    { timeout: 20_000 },
  );
  const button = await screen.findByRole("button", { name: "Simulate today's games" });
  await waitFor(() => expect(button).not.toHaveAttribute("aria-disabled", "true"));
  expect(await statusOf("east-semi1", 2)).toBe("scheduled");
}, 40_000);

it("folds the semifinals away once the finals of the leagues begin", async () => {
  await startSeason(null);
  await winGame(LAST_GAME, divisions[3].teamIds[2]);
  const games = async () =>
    (await store.getSeasonGames(SEASON)).filter(
      ({ id, status }) => status !== "completed" && id.includes("semi"),
    );
  // The team that finished higher wins every game.
  const better = [eastNorth[0], eastSouth[0], ...divisions.slice(2).map(({ teamIds: [a] }) => a)];
  for (let round = 0; round < 2; round++) {
    for (const { id, homeSeasonTeamId, awaySeasonTeamId } of await games()) {
      await winGame(
        id,
        [homeSeasonTeamId, awaySeasonTeamId].find((team) => better.includes(team))!,
      );
    }
  }
  openPage();
  expect(await screen.findByTestId("east-final-card")).toBeVisible();
  expect(screen.getByText(/The semifinals are over/)).toBeInTheDocument();
  const folded = screen.getByText("Series that are over (4)").closest("details")!;
  expect(folded).not.toHaveAttribute("open");
  expect(within(folded).getByTestId("west-semi2-card")).toBeInTheDocument();
  expect(within(folded).queryByTestId("west-final-card")).not.toBeInTheDocument();
});
