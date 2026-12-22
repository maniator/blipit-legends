import type { State } from "@feat/gameplay/context/index";
import type { HeadlessGame, HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { getRngState, random, reinitSeed } from "@shared/utils/rng";

/**
 * Stands in for the game engine, so recorded seasons don't change when games are played differently.
 * It draws the score from the game's own seed, as the engine does, so a season that hands out other
 * seeds gets other scores. Only the starters pitch, and nobody has a batting line.
 */
export const playMadeUpGame = ({ setup }: HeadlessGameOptions): HeadlessGame => {
  reinitSeed(setup.seed);
  const homeScore = Math.floor(random() * 10);
  const awayScore = Math.floor(random() * 10);
  const { startingPitcherIdx, awayPitchers = [], homePitchers = [] } = setup.playerOverrides;
  const starter = (teamIdx: 0 | 1, pitcherIds: string[], runsAllowed: number) => ({
    teamIdx,
    pitcherId: pitcherIds[startingPitcherIdx?.[teamIdx] ?? 0],
    inningEntered: 1,
    halfEntered: (1 - teamIdx) as 0 | 1,
    scoreOnEntry: [0, 0] as [number, number],
    outsPitched: 27,
    battersFaced: 27 + runsAllowed,
    pitchesThrown: 100,
    hitsAllowed: 0,
    walksAllowed: 0,
    strikeoutsRecorded: 0,
    runsAllowed,
    homersAllowed: runsAllowed,
  });
  const finalState: Partial<State> = {
    teams: [setup.awayTeam, setup.homeTeam],
    score: [awayScore, homeScore],
    // Where a game of nine full innings stands after its last out.
    inning: 10,
    atBat: 0,
    inningRuns: [[awayScore], [homeScore]],
    playLog: [],
    strikeoutLog: [],
    outLog: [],
    lineupOrder: [[], []],
    playerOverrides: [{}, {}],
    pitcherGameLog: [[starter(0, awayPitchers, homeScore)], [starter(1, homePitchers, awayScore)]],
  };
  return { finalState: finalState as State, rngState: getRngState() };
};
