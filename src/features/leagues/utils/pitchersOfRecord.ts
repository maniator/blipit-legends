/** One pitcher's part of a game, in the order the team used them. */
export interface PitcherAppearance {
  playerId: string;
  outsPitched: number;
  runsAllowed: number;
}

/** Pairs are [away, home]. */
export interface PitchedGame {
  lineScore: readonly [readonly number[], readonly number[]];
  pitchers: readonly [readonly PitcherAppearance[], readonly PitcherAppearance[]];
}

export interface PitchersOfRecord {
  winnerId: string;
  loserId: string;
}

/** A starter must finish five innings to win. */
const STARTER_MIN_OUTS = 15;

const AWAY = 0;
const HOME = 1;

const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** The first pitcher by whom the team had reached `target` outs, or had given up that many runs. */
const reachedBy = (
  pitchers: readonly PitcherAppearance[],
  count: "outsPitched" | "runsAllowed",
  target: number,
): PitcherAppearance | undefined => {
  let total = 0;
  return pitchers.find((pitcher) => (total += pitcher[count]) >= target);
};

/** The half inning in which the winner went ahead for good. */
const findDecidingHalf = (lineScore: PitchedGame["lineScore"], winner: 0 | 1) => {
  const score: [number, number] = [0, 0];
  const loser = winner === AWAY ? HOME : AWAY;
  let deciding = { inningIndex: 0, loserRuns: 0 };
  lineScore[AWAY].forEach((_, inningIndex) => {
    for (const batting of [AWAY, HOME] as const) {
      const wasAhead = score[winner] > score[loser];
      score[batting] += lineScore[batting][inningIndex] ?? 0;
      if (!wasAhead && score[winner] > score[loser]) {
        deciding = { inningIndex, loserRuns: score[loser] };
      }
    }
  });
  return deciding;
};

/**
 * Works out the winning and losing pitcher of a finished game.
 *
 * - Losing: whoever gave up the run that put the winner ahead for good.
 * - Winning: whoever pitched last for the winner before that. A starter with fewer than five
 *   innings can't win. The official scorer then picks the most effective reliever, which here is
 *   the one with the most outs, then the fewest runs.
 *
 * Every run counts against the pitcher on the mound when it scores, so the runs and outs of the
 * pitchers in order show who was pitching when. Null when they don't add up to the line score,
 * because a guess would look like a fact.
 */
export const findPitchersOfRecord = ({
  lineScore,
  pitchers,
}: PitchedGame): PitchersOfRecord | null => {
  const [awayRuns, homeRuns] = [sum(lineScore[AWAY]), sum(lineScore[HOME])];
  if (awayRuns === homeRuns) return null;

  const innings = lineScore[AWAY].length;
  const outsOf = (team: 0 | 1) => sum(pitchers[team].map((pitcher) => pitcher.outsPitched));
  const runsOffOf = (team: 0 | 1) => sum(pitchers[team].map((pitcher) => pitcher.runsAllowed));
  const addsUp =
    outsOf(HOME) === innings * 3 &&
    outsOf(AWAY) >= (innings - 1) * 3 &&
    outsOf(AWAY) <= innings * 3 &&
    runsOffOf(HOME) === awayRuns &&
    runsOffOf(AWAY) === homeRuns;
  if (!addsUp) return null;

  const winner = awayRuns > homeRuns ? AWAY : HOME;
  const loser = winner === AWAY ? HOME : AWAY;
  const { inningIndex, loserRuns } = findDecidingHalf(lineScore, winner);

  const losing = reachedBy(pitchers[loser], "runsAllowed", loserRuns + 1);
  const inningsPitchedByWinner = winner === HOME ? inningIndex + 1 : inningIndex;
  const [starter, ...relievers] = pitchers[winner];
  const ofRecord = reachedBy(pitchers[winner], "outsPitched", inningsPitchedByWinner * 3);
  const starterFellShort = ofRecord === starter && starter.outsPitched < STARTER_MIN_OUTS;
  const [bestReliever] = [...relievers].sort(
    (a, b) => b.outsPitched - a.outsPitched || a.runsAllowed - b.runsAllowed,
  );
  const winning = starterFellShort ? (bestReliever ?? starter) : ofRecord;
  return winning && losing ? { winnerId: winning.playerId, loserId: losing.playerId } : null;
};
