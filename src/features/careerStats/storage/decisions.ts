import type { TeamGame } from "@blipit/league";
import { findPitchersOfRecord } from "@feat/leagues/utils/pitchersOfRecord";

import { getDb } from "@storage/db";
import type { PitcherGameStatRecord } from "@storage/types";

type Sides<T> = [away: T, home: T];

/** Works out who won and lost a game, as its box score does. Null when what is saved isn't enough. */
const decide = ({ boxscore }: TeamGame, lines: PitcherGameStatRecord[]): TeamGame["decision"] => {
  const lineScore = boxscore?.lineScore as Sides<number[]> | undefined;
  const order = boxscore?.pitchers as Sides<string[]> | undefined;
  if (!lineScore || !order) return null;
  const byId = new Map(lines.map((line) => [line.playerId, line]));
  const appearancesOf = (ids: string[]) => ids.flatMap((id) => byId.get(id) ?? []);
  return findPitchersOfRecord({
    lineScore,
    pitchers: [appearancesOf(order[0]), appearancesOf(order[1])],
  });
};

/** `games` with the pitchers who won and lost them, as far as that can be known. */
export async function withDecisions(
  games: TeamGame[],
  gameIds: ReadonlySet<string>,
): Promise<TeamGame[]> {
  const open = games.filter(
    ({ id, decision, boxscore }) => gameIds.has(id) && !decision && boxscore,
  );
  if (open.length === 0) return games;
  const db = await getDb();
  const docs = await db.pitcherGameStats
    .find({ selector: { gameId: { $in: open.map(({ id }) => id) } } })
    .exec();
  const linesOf = new Map<string, PitcherGameStatRecord[]>(open.map(({ id }) => [id, []]));
  for (const doc of docs) {
    const line = doc.toJSON() as PitcherGameStatRecord;
    linesOf.get(line.gameId)?.push(line);
  }
  const decisions = new Map(open.map((game) => [game.id, decide(game, linesOf.get(game.id)!)]));
  return games.map((game) => ({ ...game, decision: decisions.get(game.id) ?? game.decision }));
}
