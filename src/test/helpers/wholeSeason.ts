import { deriveStandings, isPlayoffGame } from "@blipit/league";
import {
  GameHistoryStore,
  NEW_ENGINE_HISTORY_VERSION,
} from "@feat/careerStats/storage/gameHistoryStore";
import { buildGameStatRows } from "@feat/careerStats/utils/buildGameStatRows";
import type { State } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { summarizeGame, withOwnRandomness } from "@feat/gameplay/sim/headless";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { LeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { applySeasonGameResult } from "@feat/leagues/utils/applySeasonGameResult";
import { buildSeasonGameSetup } from "@feat/leagues/utils/buildSeasonGameSetup";
import { getSeed } from "@shared/utils/rng";
import { getRxStorageMemory } from "rxdb/plugins/storage-memory";
import { expect, vi } from "vitest";

import { type BallgameDb, type DbCollections, getDb } from "@storage/db";

import { createTestDb } from "./db";
import { startNewEngineGame } from "./newEngine";
import { answersTo } from "./restlessManager";

/*
 * Whole seasons to compare with each other. A test file that uses this mocks `getDb` of
 * "@storage/db" with a `vi.fn()`.
 */

const COLLECTIONS = [
  "teams",
  "players",
  "seasons",
  "seasonTeams",
  "seasonGames",
  "seasonPlayerState",
  "completedGames",
  "batterGameStats",
  "pitcherGameStats",
] as const satisfies (keyof DbCollections)[];

export type SavedRows = Record<(typeof COLLECTIONS)[number], Record<string, unknown>[]>;

let opened: BallgameDb | null = null;

/** Another device: a new database, with nothing in it or with these rows. */
export async function newDevice(rows?: SavedRows): Promise<BallgameDb> {
  await opened?.close();
  opened = await createTestDb(getRxStorageMemory());
  vi.mocked(getDb).mockResolvedValue(opened);
  for (const name of rows ? COLLECTIONS : []) {
    const { error } = await opened[name].bulkInsert(rows![name] as never[]);
    if (error.length > 0) throw new Error(`${error.length} ${name} could not be copied`);
  }
  return opened;
}

export async function readRows(db: BallgameDb): Promise<SavedRows> {
  const docs = await Promise.all(COLLECTIONS.map((name) => db[name].find().exec()));
  return Object.fromEntries(
    COLLECTIONS.map((name, i) => [name, docs[i].map((doc) => doc.toJSON())]),
  ) as unknown as SavedRows;
}

/** Closes the app and opens it again: all that is left of it are its saved rows. */
export const reload = async (db: BallgameDb): Promise<BallgameDb> => newDevice(await readRows(db));

const nameIn = ({ rosterSnapshot }: SeasonTeamRecord) => String(rosterSnapshot.name);

/** "day 3: Ants at Bees", or "final 1: Ants at Bees". */
const describeGame = (game: SeasonGameRecord, teams: Map<string, string>): string => {
  const when = isPlayoffGame(game) ? game.id.split(":").slice(1).join(" ") : `day ${game.gameDay}`;
  return `${when}: ${teams.get(game.awaySeasonTeamId)} at ${teams.get(game.homeSeasonTeamId)}`;
};

/** The moments a row was saved at, and the shirts, which change nothing and go by random IDs. */
const NOT_COMPARED = new Set([
  ...["createdAt", "updatedAt", "completedAt", "playedAt"],
  "jerseyNumber",
]);

/**
 * Everything that is saved of a season, but for NOT_COMPARED. The IDs that are drawn at random are replaced by what they stand for, so two seasons with the same teams can be compared:
 * every seed, score, stat line, pitcher's rest and the champion.
 */
export async function describeSeason(db: BallgameDb) {
  const rows = await readRows(db);
  const seasonTeams = rows.seasonTeams as unknown as SeasonTeamRecord[];
  const games = rows.seasonGames as unknown as SeasonGameRecord[];
  const [season] = rows.seasons;
  const teams = new Map(seasonTeams.map((team) => [team.id, nameIn(team)]));
  if (new Set(teams.values()).size < teams.size) throw new Error("Two teams have the same name");
  const names = new Map([
    ...rows.seasons.map(({ id }) => [id, "season"] as const),
    ...teams,
    ...seasonTeams.map((team) => [team.customTeamId, `club ${nameIn(team)}`] as const),
    ...games
      .filter((game) => !isPlayoffGame(game))
      .map((game) => [game.id, describeGame(game, teams)] as const),
  ]);
  const describe = (row: Record<string, unknown>) =>
    JSON.stringify(row, (key, value) => (NOT_COMPARED.has(key) ? undefined : value)).replace(
      /\b(?:s|st|ct|sg)_[\w-]+/g,
      (id) => names.get(id) ?? id,
    );
  const standings = deriveStandings(games, [...teams.keys()], season.rulesetVersion as number);
  return {
    champion: teams.get(season.championTeamId as string) ?? null,
    standings: standings.map(({ seasonTeamId }) => teams.get(seasonTeamId)),
    /** Seed and score of each game. */
    games: Object.fromEntries(
      games
        .map((game) => {
          const score = game.boxscore && `${game.boxscore.awayScore}-${game.boxscore.homeScore}`;
          return [describeGame(game, teams), `${game.derivedSeed} ${score}`];
        })
        .sort(([a], [b]) => (a < b ? -1 : 1)),
    ) as Record<string, string>,
    /** The teams' own pages are left out: how a new player looks isn't part of the season. */
    rows: COLLECTIONS.filter((name) => name !== "teams" && name !== "players")
      .flatMap((name) => rows[name].map((row) => `${name} ${describe(row)}`))
      .sort(),
  };
}
export type DescribedSeason = Awaited<ReturnType<typeof describeSeason>>;

/** Compares two seasons, the short parts first, so that a failure can be read. */
export function expectSameSeason(actual: DescribedSeason, expected: DescribedSeason): void {
  const { rows, ...rest } = actual;
  const { rows: expectedRows, ...expectedRest } = expected;
  expect(rest).toEqual(expectedRest);
  const known = new Set(expectedRows);
  expect(rows.find((row) => !known.has(row)) ?? "nothing else").toBe("nothing else");
  expect(rows).toHaveLength(expectedRows.length);
}

/** A season of eight generated teams, 14 days and a final. */
export const startSeason = (masterSeed: string) =>
  LeagueStore.quickStart({
    masterSeed,
    dhEnabled: true,
    autogenOptions: { count: 8, theme: "classic", parity: "balanced" },
  });

/** Answers a question of the game, or lets it pass. */
export type Manager = (decision: NonNullable<State["pendingDecision"]>) => "yes" | "pass";

/**
 * Plays a league game with somebody managing one of its teams, and saves it as the app does.
 * @returns How many questions the manager was asked.
 */
export async function playManaged(
  db: BallgameDb,
  gameId: string,
  managedTeam: 0 | 1,
  manager: Manager,
): Promise<number> {
  const read = async <T>(collection: "seasonGames" | "seasonTeams", id: string) =>
    (await db[collection].findOne(id).exec())!.toJSON() as unknown as T;
  const game = await read<SeasonGameRecord>("seasonGames", gameId);
  const home = await read<SeasonTeamRecord>("seasonTeams", game.homeSeasonTeamId);
  const away = await read<SeasonTeamRecord>("seasonTeams", game.awaySeasonTeamId);
  const setup = await buildSeasonGameSetup(db, game, home, away, managedTeam);
  const { asked, state } = withOwnRandomness(game.derivedSeed, () => {
    const { pitch, send, view } = startNewEngineGame(getSeed()!, buildSetTeamsPayload(setup));
    let questions = 0;
    while (!view().gameOver) {
      const { pendingDecision } = pitch({
        managerMode: true,
        managedTeam,
        decisionValues: DEFAULT_MANAGER_DECISION_VALUES,
      });
      if (!pendingDecision) continue;
      questions += 1;
      const [yes] = answersTo(pendingDecision);
      send(manager(pendingDecision) === "yes" ? yes : { type: "skip_decision" });
    }
    return { asked: questions, state: view() };
  });
  const summary = summarizeGame(state);
  const { statRows, pitcherRows } = buildGameStatRows(state, gameId);
  await GameHistoryStore.replaceCompletedGame(
    gameId,
    {
      playedAt: Date.now(),
      seed: game.derivedSeed,
      rngState: null,
      homeTeamId: home.customTeamId,
      awayTeamId: away.customTeamId,
      homeScore: summary.homeScore,
      awayScore: summary.awayScore,
      innings: summary.innings,
      schemaVersion: NEW_ENGINE_HISTORY_VERSION,
    },
    statRows,
    pitcherRows,
  );
  await applySeasonGameResult(db, gameId, summary);
  return asked;
}

/**
 * Plays a season to the end the hard way: the games of each day backwards, one at a time, and with
 * the app closed and opened again early on, late, and in the playoffs, each time during a game.
 * @returns The database it ends in.
 */
export async function playInOtherOrder(start: BallgameDb): Promise<BallgameDb> {
  const closeAt = ["day 3", "day 9", "final 1"];
  let db = start;
  for (;;) {
    const docs = await db.seasonGames.find({ selector: { status: "scheduled" } }).exec();
    const left = docs.map((doc) => doc.toJSON() as unknown as SeasonGameRecord);
    if (left.length === 0) break;
    const today = Math.min(...left.map(({ gameDay }) => gameDay));
    const next = left
      .filter(({ gameDay }) => gameDay === today)
      .sort((a, b) => (a.id < b.id ? 1 : -1))[0];
    if (describeGame(next, new Map()).startsWith(`${closeAt[0]}:`)) {
      closeAt.shift();
      const doc = (await db.seasonGames.findOne(next.id).exec())!;
      await doc.incrementalPatch({ status: "in_progress", claimedBy: "the closed app" });
      db = await reload(db);
    }
    const { status } = await LeagueStore.simulateGame(next.seasonId, next.id);
    if (status !== "completed") throw new Error(`${next.id} is ${status}`);
  }
  if (closeAt.length > 0) throw new Error(`The app was never closed at ${closeAt.join()}`);
  return db;
}
