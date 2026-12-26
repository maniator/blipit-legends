/** Plays many seeded games and turns them into per-team-game rates, for balance checks. */
import { Hit } from "@shared/constants/hitTypes";

import type { SimulateGameOptions } from "./simulateGame";
import { simulateGame } from "./simulateGame";

const EVENT_KEYS = {
  [Hit.Single]: "singles",
  [Hit.Double]: "doubles",
  [Hit.Triple]: "triples",
  [Hit.Homerun]: "homers",
  [Hit.Walk]: "walks",
} as const;

const emptyCounts = () => ({
  runs: 0,
  earnedRuns: 0,
  singles: 0,
  doubles: 0,
  triples: 0,
  homers: 0,
  walks: 0,
  strikeouts: 0,
  sacFlies: 0,
  doublePlays: 0,
  errors: 0,
  reachedOnError: 0,
  infieldHits: 0,
  diveAttempts: 0,
  divesMade: 0,
});

type Counts = ReturnType<typeof emptyCounts>;

export interface Rates extends Counts {
  hits: number;
  hitsPerPa: number;
  walkPct: number;
  strikeoutPct: number;
  average: number;
  babip: number;
}

const isInfield = (position: string): boolean => !position.endsWith("F");

export const measureRates = (
  games: number,
  setupFor: (game: number) => Omit<SimulateGameOptions, "seed" | "onStep"> = () => ({}),
): Rates => {
  const counts = emptyCounts();
  let batterOuts = 0;
  for (let game = 0; game < games; game++) {
    const { state } = simulateGame({
      ...setupFor(game),
      seed: 1000 + game * 7919,
      onStep: ({ action, after }) => {
        const ball = after.lastBattedBall;
        if (action.type !== "hit" || !ball) return;
        if (ball.outcome === "double_play") counts.doublePlays++;
        if (ball.outcome === "reached_on_error") counts.reachedOnError++;
        if (ball.outcome === "hit" && ball.fielder && isInfield(ball.fielder.position)) {
          counts.infieldHits++;
        }
        if (ball.effort === "dive") counts.divesMade++;
        if (ball.effort === "dive" || ball.missedDive) counts.diveAttempts++;
      },
    });
    counts.runs += state.score[0] + state.score[1];
    for (const { runsAllowed, unearnedRuns = 0 } of state.pitcherGameLog.flat()) {
      counts.earnedRuns += runsAllowed - unearnedRuns;
    }
    for (const { event } of state.playLog) counts[EVENT_KEYS[event]]++;
    counts.strikeouts += state.strikeoutLog.length;
    counts.sacFlies += state.outLog.filter((entry) => entry.isSacFly).length;
    counts.errors += state.errorLog.length;
    batterOuts += state.outLog.length;
  }

  const hits = counts.singles + counts.doubles + counts.triples + counts.homers;
  const plateAppearances = hits + counts.walks + batterOuts;
  const inPlay = plateAppearances - counts.walks - counts.strikeouts - counts.homers;
  const teamGames = games * 2;
  const perTeamGame = Object.fromEntries(
    Object.entries(counts).map(([key, count]) => [key, count / teamGames]),
  ) as Counts;
  return {
    ...perTeamGame,
    hits: hits / teamGames,
    hitsPerPa: hits / plateAppearances,
    walkPct: counts.walks / plateAppearances,
    strikeoutPct: counts.strikeouts / plateAppearances,
    average: hits / (plateAppearances - counts.walks - counts.sacFlies),
    babip: (hits - counts.homers) / inPlay,
  };
};
