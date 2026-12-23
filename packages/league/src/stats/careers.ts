import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  PitcherGameStatRecord,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
  TeamCareerSummary,
} from "./types";

/** Career batting totals by player ID, over every team the player was on. */
export function careerBattingTotals(
  rows: BatterGameStatRecord[],
): Record<string, BatterGameStatRecord["batting"] & { gamesPlayed: number; teamId: string }> {
  const results: Record<
    string,
    BatterGameStatRecord["batting"] & { gamesPlayed: number; teamId: string }
  > = {};

  for (const row of rows) {
    const existing = results[row.playerId];
    if (!existing) {
      results[row.playerId] = {
        atBats: row.batting.atBats,
        hits: row.batting.hits,
        walks: row.batting.walks,
        strikeouts: row.batting.strikeouts,
        rbi: row.batting.rbi,
        singles: row.batting.singles,
        doubles: row.batting.doubles,
        triples: row.batting.triples,
        homers: row.batting.homers,
        sacFlies: row.batting.sacFlies,
        gamesPlayed: 1,
        teamId: row.teamId,
      };
    } else {
      existing.atBats += row.batting.atBats;
      existing.hits += row.batting.hits;
      existing.walks += row.batting.walks;
      existing.strikeouts += row.batting.strikeouts;
      existing.rbi += row.batting.rbi;
      existing.singles += row.batting.singles;
      existing.doubles += row.batting.doubles;
      existing.triples += row.batting.triples;
      existing.homers += row.batting.homers;
      existing.sacFlies += row.batting.sacFlies;
      existing.gamesPlayed++;
    }
  }
  return results;
}

/** One line of batting totals for each player in the rows. */
export function totalBattingByPlayer(rows: BatterGameStatRecord[]): TeamCareerBattingStatsRow[] {
  const aggregated: Record<string, TeamCareerBattingStatsRow> = {};

  for (const row of rows) {
    const key = row.playerId;
    if (!aggregated[key]) {
      aggregated[key] = {
        playerId: key,
        nameAtGameTime: row.nameAtGameTime,
        gamesPlayed: 0,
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
      };
    }
    const agg = aggregated[key];
    agg.gamesPlayed++;
    agg.atBats += row.batting.atBats;
    agg.hits += row.batting.hits;
    agg.walks += row.batting.walks;
    agg.strikeouts += row.batting.strikeouts;
    agg.rbi += row.batting.rbi;
    agg.singles += row.batting.singles;
    agg.doubles += row.batting.doubles;
    agg.triples += row.batting.triples;
    agg.homers += row.batting.homers;
    agg.sacFlies += row.batting.sacFlies;
  }

  return Object.values(aggregated);
}

/** One line of pitching totals for each pitcher in the rows. */
export function totalPitchingByPlayer(rows: PitcherGameStatRecord[]): TeamCareerPitchingStatsRow[] {
  const aggregated: Record<string, TeamCareerPitchingStatsRow> = {};

  for (const row of rows) {
    const key = row.playerId;
    if (!aggregated[key]) {
      aggregated[key] = {
        playerId: key,
        nameAtGameTime: row.nameAtGameTime,
        gamesPlayed: 0,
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
      };
    }
    const agg = aggregated[key];
    agg.gamesPlayed++;
    agg.outsPitched += row.outsPitched;
    agg.battersFaced += row.battersFaced;
    agg.pitchesThrown += row.pitchesThrown;
    agg.hitsAllowed += row.hitsAllowed;
    agg.walksAllowed += row.walksAllowed;
    agg.strikeoutsRecorded += row.strikeoutsRecorded;
    agg.homersAllowed += row.homersAllowed;
    agg.runsAllowed += row.runsAllowed;
    agg.earnedRuns += row.earnedRuns;
    agg.saves += row.saves;
    agg.holds += row.holds;
    agg.blownSaves += row.blownSaves;
  }

  return Object.values(aggregated);
}

/**
 * A team's record over its finished games: W/L/T, runs, streak and the last ten.
 * `games` may hold the same game twice, and only games the team played in.
 */
export function summarizeCareer(teamId: string, games: CompletedGameRecord[]): TeamCareerSummary {
  // Merge, dedupe by id (imported/legacy records with homeTeamId === awayTeamId
  // match both queries and would otherwise be double-counted), then sort
  // chronologically (playedAt asc) in memory.
  const docs = Array.from(new Map(games.map((doc) => [doc.id, doc] as const)).values()).sort(
    // Ordinal id tiebreaker for equal playedAt (e.g. batch imports) — avoids
    // locale-sensitivity across JS engines and OS environments.
    (a, b) => a.playedAt - b.playedAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );

  return summarizeGames(
    docs.map((doc) => {
      // When homeTeamId === awayTeamId (self-matchup import), isHome is always true,
      // so runsFor = homeScore and runsAgainst = awayScore. This is deterministic
      // and intentional; the dedup above ensures such a game is counted exactly once.
      const isHome = doc.homeTeamId === teamId;
      return {
        runsFor: isHome ? doc.homeScore : doc.awayScore,
        runsAgainst: isHome ? doc.awayScore : doc.homeScore,
      };
    }),
  );
}

/** W/L/T, runs, streak and the last ten of one team's games, given in the order they were played. */
export function summarizeGames(
  games: readonly { runsFor: number; runsAgainst: number }[],
): TeamCareerSummary {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  let runsScored = 0;
  let runsAllowed = 0;

  // Track each game's result ("W", "L", or "T") in chronological order.
  const gameResults: ("W" | "L" | "T")[] = [];

  for (const { runsFor: rs, runsAgainst: ra } of games) {
    runsScored += rs;
    runsAllowed += ra;
    if (rs > ra) {
      wins++;
      gameResults.push("W");
    } else if (rs < ra) {
      losses++;
      gameResults.push("L");
    } else {
      ties++;
      gameResults.push("T");
    }
  }

  const gamesPlayed = wins + losses + ties;
  // Win % excludes tied games (standard baseball convention).
  const decidedGames = wins + losses;
  const winPct = decidedGames === 0 ? 0 : wins / decidedGames;
  const runDiff = runsScored - runsAllowed;
  const rsPerGame = gamesPlayed === 0 ? 0 : runsScored / gamesPlayed;
  const raPerGame = gamesPlayed === 0 ? 0 : runsAllowed / gamesPlayed;

  // Compute current streak from the end of the gameResults array.
  let streak = "-";
  if (gameResults.length > 0) {
    const last = gameResults[gameResults.length - 1];
    let count = 0;
    for (let i = gameResults.length - 1; i >= 0 && gameResults[i] === last; i--) count++;
    streak = last + count;
  }

  // Compute last-10 record — single pass instead of three filter() passes.
  const last10Games = gameResults.slice(-10);
  let last10Wins = 0;
  let last10Losses = 0;
  let last10Ties = 0;
  for (const r of last10Games) {
    if (r === "W") last10Wins++;
    else if (r === "L") last10Losses++;
    else last10Ties++;
  }

  return {
    gamesPlayed,
    wins,
    losses,
    ties,
    winPct,
    runsScored,
    runsAllowed,
    runDiff,
    rsPerGame,
    raPerGame,
    streak,
    last10: { wins: last10Wins, losses: last10Losses, ties: last10Ties },
  };
}

/**
 * The stat lines that belong to a season, in the order its games were scheduled. `games` are the
 * season's finished games: the lines of a game that never counted stay out.
 */
export function rowsOfSeason<Row extends { gameId: string }>(
  rows: Row[],
  games: { id: string; gameDay: number }[],
): Row[] {
  const dayOf = new Map(games.map(({ id, gameDay }) => [id, gameDay]));
  return rows
    .filter(({ gameId }) => dayOf.has(gameId))
    .sort((a, b) => dayOf.get(a.gameId)! - dayOf.get(b.gameId)!);
}
