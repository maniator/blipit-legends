/**
 * Turns a game of a previous version into one that the engine plays on, from where it stands:
 * inning, score, outs, count, runners, lineups, pitch counts and everything in the box score.
 */
import {
  type BatterLine,
  type Book,
  createGame,
  type Game,
  openBook,
  type PitcherLine,
  type SavedGame,
  saveGame,
  type Situation,
  type TeamSheet,
} from "@blipit/engine";
import type { PitcherLogEntry, StrikeoutEntry } from "@feat/gameplay/context/gameLogTypes";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { backfillRestoredState } from "@feat/gameplay/context/initialState";
import { createPitcherLogEntry, pushPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import { canCarryOver } from "@feat/gameplay/utils/canCarryOver";
import { Hit } from "@shared/constants/hitTypes";

import { withNineSpots } from "./lineups";
import { setupFrom, type Side, SIDES } from "./teams";
import { show } from "./view";

export interface CarriedGame {
  game: SavedGame;
  view: State;
}

const other = (side: Side): Side => (1 - side) as Side;
const both = <T>(read: (side: Side) => T): [T, T] => [read(0), read(1)];
const activePitcher = (state: State, side: Side): string | undefined =>
  state.rosterPitchers[side][state.activePitcherIdx[side]];

/** Outs and other turns at bat that ended without a hit or a walk. */
const isAtBat = ({ isSacFly, noAtBat }: StrikeoutEntry): boolean => !isSacFly && !noAtBat;

/** A state of any age, with all that the engine needs, or null when it has no teams to go on with. */
const prepare = (old: State, id: string): State | null => {
  const state = { ...backfillRestoredState(old), gameInstanceId: id, pendingDecision: null };
  if (!canCarryOver(state)) return null;
  // Nobody comes back into a game, so they can't fill an open spot either.
  const benches = both((side) =>
    state.rosterBench[side].filter((player) => !state.substitutedOut[side].includes(player)),
  );
  const whole = withNineSpots({ ...state, rosterBench: benches });
  // The same batter is up, also when somebody was listed twice.
  const batterIndex = both((side) => {
    const up = state.batterIndex[side];
    const slot = whole.lineupOrder[side].indexOf(state.lineupOrder[side][up]);
    return slot < 0 ? up % 9 : slot;
  });
  // Older saves have no list of pitchers, or one that misses who is in now.
  const pitcherGameLog = SIDES.reduce((log, side) => {
    const pitcher = activePitcher(whole, side)!;
    return log[side].at(-1)?.pitcherId === pitcher
      ? log
      : pushPitcherLogEntry(log, side, createPitcherLogEntry(side, pitcher, whole));
  }, whole.pitcherGameLog);
  return { ...whole, batterIndex, pitcherGameLog };
};

/**
 * The state with whoever started the game on the mound, because the computer leaves a starter in
 * for longer. A pitcher who also bats stays the starter: only then may he do both.
 */
const withStarters = (state: State): State => ({
  ...state,
  activePitcherIdx: both((side) => {
    const now = state.activePitcherIdx[side];
    const starter = state.pitcherGameLog[side][0].pitcherId;
    const hitters = [...state.lineupOrder[side], ...state.rosterBench[side]];
    const first = state.rosterPitchers[side].indexOf(starter);
    const isKnown = first >= 0 && !hitters.includes(starter);
    return isKnown && !hitters.includes(activePitcher(state, side)!) ? first : now;
  }),
});

/**
 * Who is on base. Older saves only know that somebody is: then it is whoever batted last and
 * isn't on base yet, the latest one on the lowest base.
 */
const basesOf = (state: State): Situation["bases"] => {
  const { atBat: batting, baseLayout, baseRunnerIds } = state;
  const order = state.lineupOrder[batting];
  const up = state.batterIndex[batting];
  const known = baseRunnerIds.map((id, base) =>
    baseLayout[base] && id && order.includes(id) ? id : null,
  );
  const before = order.map((_, i) => order[(up - 1 - i + 2 * order.length) % order.length]);
  const unknown = before.filter((id) => !known.includes(id));
  const pitcher = activePitcher(state, other(batting))!;
  const unearned = [...(state.unearnedRunnerIds ?? []), ...(state.missedOutRunnerIds ?? [])];
  return baseLayout.map((taken, base) => {
    if (!taken) return null;
    const id = known[base] ?? unknown.shift()!;
    return { id, pitcher, earned: !unearned.includes(id) };
  }) as Situation["bases"];
};

/** No pitch yet in this half inning. Extra innings begin with a runner on second. */
const isFreshHalf = ({ outs, balls, strikes, baseLayout, inningRuns, inning, atBat }: State) =>
  outs + balls + strikes === 0 &&
  baseLayout.every((taken, base) => !taken || (base === 1 && inning > 9)) &&
  !inningRuns[atBat][inning - 1];

const situationOf = (state: State, fresh: Game): Situation => {
  const { inning, atBat, balls, strikes, outs, score, pitchKey } = state;
  const asked = [
    isFreshHalf(state) && "half:fresh",
    state.defensiveShiftOffered && "half:shift",
    state.suppressNextDecision && "afterWalk",
    state.decisionSettled && "person",
  ].filter((mark) => mark !== false && mark !== undefined);
  return {
    ...fresh.now,
    inning,
    batting: atBat,
    outs: Math.min(outs, 2),
    balls: Math.min(balls, 3),
    strikes: Math.min(strikes, 2),
    score: [score[0], score[1]],
    bases: basesOf(state),
    pitchNo: pitchKey,
    style: state.pinchHitterStrategy ?? null,
    asked,
    missedOuts: state.missedOuts ?? 0,
    teams: both((side) => {
      const team = fresh.now.teams[side];
      const pitcher = activePitcher(state, side)!;
      const used = state.pitcherGameLog[side]
        .map(({ pitcherId }) => pitcherId)
        .filter((id) => id !== pitcher && !state.lineupOrder[side].includes(id));
      const gone = new Set([...state.substitutedOut[side], ...used]);
      return {
        ...team,
        up: state.batterIndex[side] % 9,
        fielders: { ...team.fielders, P: pitcher },
        bullpen: team.bullpen.filter((id) => id !== pitcher && !gone.has(id)),
        used: [...gone],
        pitches: state.pitcherPitchCount[side],
        battersFaced: state.pitcherBattersFaced[side],
        allowed: state.pitcherGameLog[side].at(-1)!.runsAllowed,
        turns: { ...state.batterPlateAppearances[side] },
        shift: side !== atBat && state.defensiveShift,
      };
    }),
  };
};

const NO_BATTING: BatterLine = {
  pa: 0,
  ab: 0,
  r: 0,
  h: 0,
  doubles: 0,
  triples: 0,
  hr: 0,
  rbi: 0,
  bb: 0,
  ibb: 0,
  hbp: 0,
  so: 0,
  sb: 0,
  cs: 0,
  sf: 0,
  sh: 0,
};

const battingOf = (state: State, side: Side): Record<string, BatterLine> => {
  const lines: Record<string, BatterLine> = {};
  const lineOf = (id: string) => (lines[id] ??= { ...NO_BATTING });
  const isOurs = ({ team }: { team: Side }) => team === side;
  for (const { playerId, event, rbi = 0 } of state.playLog.filter(isOurs)) {
    const line = lineOf(playerId);
    line.pa++;
    line.rbi += rbi;
    if (event === Hit.Walk) {
      line.bb++;
      continue;
    }
    line.ab++;
    line.h++;
    if (event === Hit.Double) line.doubles++;
    if (event === Hit.Triple) line.triples++;
    if (event === Hit.Homerun) line.hr++;
  }
  for (const entry of state.outLog.filter(isOurs)) {
    const line = lineOf(entry.playerId);
    line.pa++;
    line.rbi += entry.rbi ?? 0;
    if (isAtBat(entry)) line.ab++;
    if (entry.isSacFly) line.sf++;
  }
  for (const { playerId } of state.strikeoutLog.filter(isOurs)) lineOf(playerId).so++;
  return lines;
};

const leadOnEntry = ({ scoreOnEntry }: PitcherLogEntry, side: Side): number =>
  scoreOnEntry[side] - scoreOnEntry[other(side)];

const pitchingOf = (state: State, side: Side): Record<string, PitcherLine> =>
  Object.fromEntries(
    state.pitcherGameLog[side].map((entry, i, all) => {
      const next = all[i + 1];
      const leadAfter = next
        ? leadOnEntry(next, side)
        : state.score[side] - state.score[other(side)];
      const cameInWith = leadOnEntry(entry, side);
      const line: PitcherLine = {
        outs: entry.outsPitched,
        bf: entry.battersFaced,
        pitches: entry.pitchesThrown,
        strikes: 0,
        h: entry.hitsAllowed,
        r: entry.runsAllowed,
        er: entry.runsAllowed - (entry.unearnedRuns ?? 0),
        hr: entry.homersAllowed,
        bb: entry.walksAllowed,
        ibb: 0,
        hbp: 0,
        so: entry.strikeoutsRecorded,
        inherited: 0,
        inheritedScored: 0,
        cameInWith,
        lostLead: cameInWith > 0 && leadAfter <= 0,
        decision: null,
      };
      return [entry.pitcherId, line];
    }),
  );

/** The first pitcher by whom the team had given up `target` runs, or got that many outs. */
const pitcherAt = (
  log: PitcherLogEntry[],
  count: "outsPitched" | "runsAllowed",
  target: number,
): string => {
  let total = 0;
  return (log.find((entry) => (total += entry[count]) >= target) ?? log.at(-1)!).pitcherId;
};

/** The pitchers who win and lose if the score stays as it is. Nobody while it is level. */
const pitchersOfRecord = (
  { score, pitcherGameLog }: State,
  lines: [number[], number[]],
): Pick<Book["now"], "toWin" | "toLose"> => {
  if (score[0] === score[1]) return { toWin: null, toLose: null };
  const winner: Side = score[0] > score[1] ? 0 : 1;
  const loser = other(winner);
  const runs: [number, number] = [0, 0];
  let wentAhead = { inning: 0, loserRuns: 0 };
  lines[0].forEach((_, inning) => {
    for (const batting of SIDES) {
      const wasAhead = runs[winner] > runs[loser];
      runs[batting] += lines[batting][inning] ?? 0;
      if (!wasAhead && runs[winner] > runs[loser]) wentAhead = { inning, loserRuns: runs[loser] };
    }
  });
  // The home team pitches first in every inning.
  const outsBefore = 3 * (winner === 1 ? wentAhead.inning + 1 : wentAhead.inning);
  return {
    toWin: pitcherAt(pitcherGameLog[winner], "outsPitched", outsBefore),
    toLose: pitcherAt(pitcherGameLog[loser], "runsAllowed", wentAhead.loserRuns + 1),
  };
};

/** Everyone who held each spot in the order. Those who left come in the order in which they did. */
const slotsOf = (state: State, side: Side): string[][] => {
  const left = state.substitutedOut[side];
  const turns = [...state.playLog, ...state.outLog].filter(({ team }) => team === side);
  return state.lineupOrder[side].map((now, slot) => {
    const batted = turns.filter(({ batterNum }) => batterNum === slot + 1).map((t) => t.playerId);
    const before = left.filter((id) => id !== now && batted.includes(id));
    return [...new Set([...before, now])];
  });
};

/** The box score so far. The list of plays starts empty: a previous version didn't keep one. */
const bookOf = (state: State, now: Situation, empty: Book): Book => {
  const { inning, atBat, score, inningRuns } = state;
  const lines = both((side) => {
    // A finished game can stand at the start of an inning that nobody played.
    const isUnplayed = state.gameOver && isFreshHalf(state);
    const batted = side <= atBat && !isUnplayed ? inning : inning - 1;
    return Array.from({ length: batted }, (_, i) => inningRuns[side][i] ?? 0);
  });
  const onBase = now.bases.flatMap((runner) => (runner ? [runner.id] : []));
  return {
    ...empty,
    innings: inning,
    teams: both((side) => {
      const batters = battingOf(state, side);
      // Before errors had a list of their own, they were only noted with the batter.
      const errors = state.errorLog?.length
        ? state.errorLog.filter(({ team }) => team === side)
        : state.outLog.filter(({ team, reachedOnError }) => team !== side && reachedOnError);
      return {
        ...empty.teams[side],
        line: lines[side],
        runs: score[side],
        hits: Object.values(batters).reduce((sum, { h }) => sum + h, 0),
        errors: errors.length,
        order: slotsOf(state, side),
        mound: [...new Set(state.pitcherGameLog[side].map(({ pitcherId }) => pitcherId))],
        batters,
        pitchers: pitchingOf(state, side),
      };
    }),
    now: {
      inning,
      batting: atBat,
      fresh: isFreshHalf(state),
      onBase,
      left: onBase.length,
      ...pitchersOfRecord(state, lines),
    },
  };
};

/** Whoever pitches now is in the bullpen's list, also a starter who came in as a reliever. */
const withPitcher = (
  { startingPitcher, bullpen }: TeamSheet,
  pitcher: string,
): readonly string[] =>
  pitcher === startingPitcher || bullpen.includes(pitcher) ? bullpen : [...bullpen, pitcher];

/**
 * @param id The game's own id, which its result is counted under.
 * @returns Null when the save is too old to go on: it says nothing about who plays.
 */
export const carryOver = (old: State, id: string, seed: number): CarriedGame | null => {
  const state = prepare(old, id);
  if (!state) return null;
  const { substitutedOut } = state;
  // The sheet says who is there. Those who left still need their names and ratings.
  const setup = setupFrom(withStarters(state), seed);
  const everyone = setupFrom({ ...state, rosterBench: substitutedOut }, seed);
  const game = createGame({
    ...setup,
    teams: both((side) => ({
      ...setup.teams[side],
      bullpen: withPitcher(setup.teams[side], activePitcher(state, side)!),
      players: { ...everyone.teams[side].players, ...setup.teams[side].players },
    })),
  });
  const empty = openBook(game.setup);
  // Before the first pitch there is nothing to carry over but the teams.
  if (state.pitchKey === 0 && !state.gameOver) {
    const running = { game, book: empty, current: [], closed: [] };
    return { game: saveGame(running), view: show(state, running) };
  }
  const now = situationOf(state, game);
  const book = bookOf(state, now, empty);
  // One that is over is only looked at.
  if (state.gameOver) {
    const saved = saveGame({ game, book: { ...book, over: true }, current: [], closed: [] });
    return { game: { ...saved, snapshot: null }, view: state };
  }
  // The engine begins a game when it has said nothing yet, so this one starts counting at 1.
  const carried: Game = { ...game, now, nextEvent: 1 };
  const running = { game: carried, book: { ...book, next: 1 }, current: [], closed: [] };
  return { game: saveGame(running), view: show(state, running) };
};
