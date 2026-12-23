/** The lines on the back of a player's card, worked out from the player's games. */
import {
  type TeamCareerBattingStatsRow,
  type TeamGame,
  totalBattingByPlayer,
  totalPitchingByPlayer,
} from "@blipit/league";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

import type { CareerParts, GamePart } from "./gameChoices";
import type { PitchingTotals } from "./statColumns";

export interface CardRow<Totals> {
  part: GamePart;
  totals: Totals;
}

export interface CardRows<Totals> {
  leagues: { key: string; name: string; rows: CardRow<Totals>[] }[];
  /** Counts toward the career line, though nobody knows any more which season it was. */
  older: CardRow<Totals> | null;
  /** Regular seasons together. Null for someone who never played in a league. */
  career: CardRow<Totals> | null;
  /** What doesn't count toward the career line. */
  others: CardRow<Totals>[];
}

type Line = { gameId: string };

/** The rows that have any of `lines` in them. Seasons go from the oldest down, as on a real card. */
export function cardRows<L extends Line, Totals>({
  parts,
  lines,
  totalsOf,
}: {
  parts: CareerParts;
  lines: L[];
  totalsOf: (lines: L[], games: TeamGame[]) => Totals | undefined;
}): CardRows<Totals> {
  const rowOf = (part: GamePart | null): CardRow<Totals>[] => {
    if (!part) return [];
    const ids = new Set(part.games.map(({ id }) => id));
    const own = lines.filter(({ gameId }) => ids.has(gameId));
    const totals = own.length > 0 ? totalsOf(own, part.games) : undefined;
    return totals ? [{ part, totals }] : [];
  };
  const [older = null] = rowOf(parts.older);
  const [career = null] = rowOf(
    parts.league && {
      ...parts.league,
      label: "Career",
      // Otherwise it looks as if it should be the sum of all the lines.
      note: parts.playoffs || parts.exhibitions ? "Regular seasons" : undefined,
    },
  );
  return {
    leagues: [...parts.leagues]
      .reverse()
      .map(({ key, name, seasons }) => ({ key, name, rows: seasons.flatMap(rowOf) }))
      .filter(({ rows }) => rows.length > 0),
    older,
    career,
    others: [parts.playoffs, parts.exhibitions].flatMap(rowOf),
  };
}

export const battingTotals = (
  lines: BatterGameStatRecord[],
): TeamCareerBattingStatsRow | undefined => totalBattingByPlayer(lines)[0];

const isTie = ({ runsFor, runsAgainst }: TeamGame): boolean => runsFor === runsAgainst;

/** With the pitcher's wins and losses, if they are known of every game that somebody won. */
export function pitchingTotals(
  lines: PitcherGameStatRecord[],
  games: TeamGame[],
): PitchingTotals | undefined {
  const [totals] = totalPitchingByPlayer(lines);
  if (!totals) return undefined;
  const own = new Set(lines.map(({ gameId }) => gameId));
  const decisions = games
    .filter((game) => own.has(game.id) && !isTie(game))
    .map(({ decision }) => decision);
  if (!decisions.every((decision) => decision !== null)) return totals;
  const wins = decisions.filter(({ winnerId }) => winnerId === totals.playerId).length;
  const losses = decisions.filter(({ loserId }) => loserId === totals.playerId).length;
  return { ...totals, decisions: `${wins}-${losses}` };
}
