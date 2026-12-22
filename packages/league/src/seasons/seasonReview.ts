import type { TeamStandingRow } from "./standings";
import type { SeasonGameRecord } from "./types";

export interface TitleRace {
  champion: TeamStandingRow;
  /** Second place, best first: more than one team when they had the same record. */
  rivals: TeamStandingRow[];
  /** 0 when the champion had that record too, so that run differential decided it. */
  gamesAhead: number;
}

/** How close the title was. Null for a season with fewer than two teams. */
export const titleRace = ([champion, ...others]: TeamStandingRow[]): TitleRace | null => {
  if (!champion || others.length === 0) return null;
  const [second] = others;
  return {
    champion,
    rivals: others.filter(({ winPct }) => winPct === second.winPct),
    gamesAhead: (champion.wins - second.wins + second.losses - champion.losses) / 2,
  };
};

export type BestGameKind = "biggest-win" | "comeback" | "longest" | "most-runs";

export interface BestGame {
  kind: BestGameKind;
  game: SeasonGameRecord;
  awayScore: number;
  homeScore: number;
  innings: number;
  /** Runs the winner once trailed by. */
  deficit: number;
}

type Boxscore = {
  awayScore?: unknown;
  homeScore?: unknown;
  /** Runs in each inning, away first. Missing from games finished before 2026-12-22. */
  lineScore?: [number[], number[]];
};

const REGULATION_INNINGS = 9;
/** A smaller lead is lost in nearly every game. */
const SMALLEST_COMEBACK = 3;

/** The most runs the winner trailed by after any half-inning. */
const deficitOvercome = ([away, home]: [number[], number[]], homeWon: boolean): number => {
  let lead = 0;
  let deepest = 0;
  const count = (runsForWinner: number) => {
    lead += runsForWinner;
    deepest = Math.min(deepest, lead);
  };
  away.forEach((runs, inning) => {
    count(homeWon ? -runs : runs);
    const answer = home[inning] ?? 0;
    count(homeWon ? answer : -answer);
  });
  return -deepest;
};

/**
 * Only games with a line score: a forfeit has an empty one, and some older games have none because
 * their score was drawn at random and nobody played them.
 */
const playedGame = (game: SeasonGameRecord): Omit<BestGame, "kind"> | null => {
  const { awayScore, homeScore, lineScore } = (game.boxscore ?? {}) as Boxscore;
  if (game.status !== "completed" || !lineScore?.[0].length) return null;
  if (typeof awayScore !== "number" || typeof homeScore !== "number") return null;
  return {
    game,
    awayScore,
    homeScore,
    innings: lineScore[0].length,
    deficit: awayScore === homeScore ? 0 : deficitOvercome(lineScore, homeScore > awayScore),
  };
};

type Played = Omit<BestGame, "kind">;

const CONTESTS: { kind: BestGameKind; size: (game: Played) => number; atLeast: number }[] = [
  { kind: "comeback", size: ({ deficit }) => deficit, atLeast: SMALLEST_COMEBACK },
  { kind: "longest", size: ({ innings }) => innings, atLeast: REGULATION_INNINGS + 1 },
  {
    kind: "biggest-win",
    size: ({ awayScore, homeScore }) => Math.abs(awayScore - homeScore),
    atLeast: 1,
  },
  { kind: "most-runs", size: ({ awayScore, homeScore }) => awayScore + homeScore, atLeast: 1 },
];

/** The season's games worth looking back at. No game is listed twice; the earliest wins a tie. */
export const bestGames = (games: SeasonGameRecord[]): BestGame[] => {
  const left = games
    .map(playedGame)
    .filter((game) => game !== null)
    .sort((a, b) => a.game.gameDay - b.game.gameDay || (a.game.id < b.game.id ? -1 : 1));
  const picked: BestGame[] = [];
  for (const { kind, size, atLeast } of CONTESTS) {
    const most = Math.max(...left.map(size));
    const index = left.findIndex((game) => size(game) === most);
    if (index < 0 || most < atLeast) continue;
    picked.push({ kind, ...left.splice(index, 1)[0] });
  }
  return picked;
};
