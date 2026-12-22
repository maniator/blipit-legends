/** Puts leagues, seasons and games with stat lines into a test database. */
import type { BallgameDb } from "@storage/db";
import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  PitcherGameStatRecord,
} from "@storage/types";

type SeasonStatus = "active" | "complete" | "abandoned";

interface SeasonOptions {
  id: string;
  name: string;
  status?: SeasonStatus;
  /** Its place in a league that began with `firstSeasonId`. */
  number?: number;
  firstSeasonId?: string;
  createdAt?: number;
  /** Id of a team, not of its entry in the season. */
  champion?: string;
  teamIds: string[];
}

/** The id under which a team is in a season. */
export const entryId = (seasonId: string, teamId: string): string => `st_${seasonId}_${teamId}`;

export async function addSeason(
  db: BallgameDb,
  {
    id,
    name,
    status = "complete",
    number = 1,
    firstSeasonId = id,
    createdAt = 1,
    champion,
    teamIds,
  }: SeasonOptions,
): Promise<void> {
  await db.seasons.insert({
    id,
    name,
    status,
    createdAt,
    preset: "mini",
    seasonLength: "sprint",
    masterSeed: "seed",
    leagues: [],
    currentGameDay: 0,
    rulesetVersion: 1,
    ...(champion && { championTeamId: entryId(id, champion) }),
    ...(number > 1 && { featureFlags: { line: { firstSeasonId, number } } }),
  });
  await db.seasonTeams.bulkInsert(
    teamIds.map((teamId) => ({
      id: entryId(id, teamId),
      seasonId: id,
      leagueId: "lg",
      customTeamId: teamId,
      rosterSnapshot: { city: "Gumbo", name: teamId, lineup: [], bench: [], pitchers: [] },
      wins: 0,
      losses: 0,
      ties: 0,
      runDifferential: 0,
    })),
  );
}

type BattingLine = Partial<BatterGameStatRecord["batting"]>;
type PitchingLine = Partial<
  Omit<PitcherGameStatRecord, "id" | "gameId" | "teamId" | "opponentTeamId" | "playerId">
>;

export interface GameOptions {
  id: string;
  /** Missing for an exhibition. */
  seasonId?: string;
  gameDay?: number;
  home?: string;
  away?: string;
  /** Home first. */
  score?: [home: number, away: number];
  playedAt?: number;
  /** By player id, for the home team. */
  batting?: Record<string, BattingLine>;
  pitching?: Record<string, PitchingLine>;
  /** Pitchers who won and lost it. */
  decision?: { winnerId: string; loserId: string };
  isForfeit?: boolean;
  /** What else the schedule has about it, such as the line score. */
  boxscore?: Record<string, unknown>;
  /** The id it has in the career history, when that isn't the one in the schedule. */
  runId?: string;
  /** Left out of the schedule, as when the season was deleted. */
  isUnscheduled?: boolean;
}

export async function addGame(
  db: BallgameDb,
  {
    id,
    seasonId,
    gameDay = 0,
    home = "us",
    away = "them",
    score: [homeScore, awayScore] = [3, 1],
    playedAt = 1_700_000_000_000 + gameDay,
    batting = {},
    pitching = {},
    decision,
    isForfeit = false,
    boxscore = {},
    runId = id,
    isUnscheduled = false,
  }: GameOptions,
): Promise<void> {
  if (seasonId && !isUnscheduled) {
    await db.seasonGames.insert({
      id,
      seasonId,
      gameDay,
      homeSeasonTeamId: entryId(seasonId, home),
      awaySeasonTeamId: entryId(seasonId, away),
      seriesId: "series",
      status: "completed",
      boxscore: {
        homeScore,
        awayScore,
        innings: 9,
        ...boxscore,
        ...(isForfeit && { lineScore: [[], []] }),
        ...(decision && { officialScore: decision }),
      },
      derivedSeed: `seed ${id}`,
      completedAt: playedAt,
    });
  }
  if (isForfeit) return;
  const run: CompletedGameRecord = {
    id: runId,
    playedAt,
    seed: `seed ${id}`,
    rngState: 1,
    homeTeamId: home,
    awayTeamId: away,
    homeScore,
    awayScore,
    innings: 9,
    schemaVersion: 1,
  };
  await db.completedGames.insert(run);
  const lineOf = (playerId: string) => ({
    id: `${runId}:${home}:${playerId}`,
    gameId: runId,
    teamId: home,
    opponentTeamId: away,
    playerId,
    nameAtGameTime: `Name ${playerId}`,
    createdAt: playedAt,
    schemaVersion: 1,
  });
  await db.batterGameStats.bulkInsert(
    Object.entries(batting).map(([playerId, line]) => ({
      ...lineOf(playerId),
      role: "batter" as const,
      batting: {
        atBats: 0,
        hits: 0,
        walks: 0,
        strikeouts: 0,
        rbi: 0,
        singles: 0,
        doubles: 0,
        triples: 0,
        homers: 0,
        sacFlies: 0,
        ...line,
      },
    })),
  );
  await db.pitcherGameStats.bulkInsert(
    Object.entries(pitching).map(([playerId, line]) => ({
      ...lineOf(playerId),
      outsPitched: 0,
      battersFaced: 0,
      pitchesThrown: 0,
      hitsAllowed: 0,
      walksAllowed: 0,
      strikeoutsRecorded: 0,
      homersAllowed: 0,
      runsAllowed: 0,
      earnedRuns: 0,
      saves: 0,
      holds: 0,
      blownSaves: 0,
      ...line,
    })),
  );
}

/**
 * A long career of the team "us" with the batter "bat" and the pitcher "arm": 17 seasons in three
 * leagues (Alpha 1 to 10, Beta 1 to 4, Gamma 1 to 3) of two games each, a win and a loss.
 *
 * Alpha 2 is abandoned, Alpha 3 has a forfeit, Alpha 10 a playoff game and the title, and Gamma 3
 * goes on. On top come two exhibitions and a game of a season that isn't stored. In all games:
 * 34 of a regular season, 1 forfeit, 1 playoff game, 2 exhibitions, 1 older one = 39.
 */
export async function addLongCareer(db: BallgameDb): Promise<void> {
  const leagues = [
    { name: "Alpha", seasons: 10 },
    { name: "Beta", seasons: 4 },
    { name: "Gamma", seasons: 3 },
  ];
  let day = 0;
  const line = (hits: number) => ({
    batting: { bat: { atBats: 4, hits, singles: hits } },
    pitching: { arm: { outsPitched: 27, earnedRuns: 1, runsAllowed: 1, strikeoutsRecorded: 5 } },
  });
  for (const { name, seasons } of leagues) {
    for (let number = 1; number <= seasons; number++) {
      const id = `${name}${number}`;
      const isLast = name === "Gamma" && number === seasons;
      await addSeason(db, {
        id,
        name: number === 1 ? `${name} League` : `${name} League, Season ${number}`,
        status: id === "Alpha2" ? "abandoned" : isLast ? "active" : "complete",
        number,
        firstSeasonId: `${name}1`,
        createdAt: ++day,
        champion: id === "Alpha10" ? "us" : undefined,
        teamIds: ["us", "them"],
      });
      const game = (rest: Partial<GameOptions>, gameDay: number) =>
        addGame(db, {
          id: `sg_${id}_${gameDay}`,
          seasonId: id,
          gameDay,
          playedAt: 1_700_000_000_000 + ++day * 86_400_000,
          ...rest,
        });
      await game({ score: [3, 1], ...line(2) }, 0);
      await game({ score: [2, 5], ...line(1) }, 1);
      if (id === "Alpha3") await game({ score: [9, 0], isForfeit: true }, 2);
      if (id === "Alpha10") await game({ id: `${id}:final:1`, score: [4, 0], ...line(3) }, 2);
    }
  }
  await addGame(db, { id: "game_1", score: [1, 0], ...line(0) });
  await addGame(db, { id: "game_2", score: [0, 1], ...line(0) });
  await addGame(db, { id: "sg_gone", score: [6, 5], ...line(4) });
}
