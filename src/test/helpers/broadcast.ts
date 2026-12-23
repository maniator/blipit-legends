import { openSaved } from "@blipit/engine";
import type { GameAction, PlayEvent, State } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import type { ManagerChoices } from "@feat/gameplay/context/newEngine";
import { goOn, throwPitch } from "@feat/gameplay/context/newEngine";
import { derivePlayEvent } from "@feat/gameplay/context/playEvents";
import { carryOver } from "@feat/gameplay/engineAdapter/carryOver";
import { newEngine } from "@feat/gameplay/engineAdapter/session";
import type { Session } from "@feat/gameplay/engineAdapter/sessionType";
import { generateRoster } from "@shared/utils/roster";

import { makeState } from "./gameplay";

const RELIEVERS = 3;

/** A complete two-team starting state with benches and bullpens, so every event kind can occur. */
export const makeMatchupState = (
  away = "Harbor Kites",
  home = "Mesa Foxes",
  { reserves = 3, relievers = RELIEVERS } = {},
): State => {
  const rosters = [generateRoster(away), generateRoster(home)];
  const pitchers = rosters.map((r) => [
    r.pitcher.id,
    ...Array.from({ length: relievers }, (_, i) => `${r.pitcher.id}_r${i + 1}`),
  ]) as [string[], string[]];
  const bench = rosters.map((r) =>
    Array.from({ length: reserves }, (_, i) => `${r.batters[0].id}_bench${i}`),
  ) as [string[], string[]];
  return makeState({
    teams: [away, home],
    lineupOrder: rosters.map((r) => r.batters.map((b) => b.id)) as [string[], string[]],
    lineupPositions: rosters.map((r) => r.batters.map((b) => b.position)) as [string[], string[]],
    rosterPitchers: pitchers,
    rosterBench: bench,
  });
};

export interface PlayedGame {
  events: PlayEvent[];
  actions: GameAction[];
  final: State;
  log: string[];
}

/** Set to run the broadcast tests on other games than usual: this is added to every seed. */

/** Plays a full game through the engine, from the first pitch or from a situation already underway. */
export const playGame = (
  seed: number,
  initial: State = makeMatchupState(),
  decisionValues = DEFAULT_MANAGER_DECISION_VALUES,
): PlayedGame => {
  const playedSeed = seed + Number(process.env.BROADCAST_SEED ?? 0);
  const choices: ManagerChoices = {
    managerMode: false,
    managedTeam: 0,
    strategy: "balanced",
    decisionValues,
  };
  const occupied = initial.baseLayout.some(Boolean);
  const midGame =
    initial.pitchKey > 0 ||
    initial.inning > 1 ||
    initial.atBat !== 0 ||
    initial.score.some((runs) => runs > 0) ||
    occupied ||
    initial.outs > 0 ||
    initial.balls > 0 ||
    initial.strikes > 0;
  const id = initial.gameInstanceId ?? "broadcast";
  let session: Session;
  if (!midGame) {
    session = newEngine.start({ ...initial, gameInstanceId: id }, playedSeed) as Session;
  } else {
    const carried = carryOver(
      { ...initial, pitchKey: initial.pitchKey || 1, gameInstanceId: id },
      id,
      playedSeed,
    );
    if (!carried) throw new Error("These teams cannot play");
    const opened = openSaved(JSON.parse(JSON.stringify(carried.game)));
    if (!opened.ok) throw new Error(`not opened: ${opened.why}`);
    session = { running: opened.running, view: carried.view, closed: [], notes: [] };
  }
  const events: PlayEvent[] = [];
  const actions: GameAction[] = [];
  const log: string[] = [];
  let nextSeq = 1;
  const take = (action: GameAction) => {
    actions.push(action);
    const step = newEngine.act(session, action);
    log.push(...step.lines);
    for (const event of step.events) events.push({ ...event, seq: nextSeq++ } as PlayEvent);
    session = step.game as Session;
  };
  for (let i = 0; i < 3000 && !session.view.gameOver; i++) {
    take(throwPitch(choices));
    if (session.answered) take(goOn());
  }
  return { events, actions, final: session.view, log };
};

/** A lineup swap the picture can describe, without asking the engine to play the pitch. */
export const swapBatter = (
  state: State,
  {
    teamIdx,
    lineupIdx,
    benchPlayerId,
  }: { teamIdx: 0 | 1; lineupIdx: number; benchPlayerId: string },
): State => {
  const lineup = state.lineupOrder.map((ids) => [...ids]) as [string[], string[]];
  const bench = state.rosterBench.map((ids) => [...ids]) as [string[], string[]];
  const outId = lineup[teamIdx][lineupIdx];
  lineup[teamIdx][lineupIdx] = benchPlayerId;
  bench[teamIdx] = bench[teamIdx].map((id) => (id === benchPlayerId ? outId : id));
  const baseRunnerIds = [...state.baseRunnerIds] as [string | null, string | null, string | null];
  const onBase = baseRunnerIds.indexOf(outId);
  if (onBase >= 0 && state.baseLayout[onBase]) baseRunnerIds[onBase] = benchPlayerId;
  const substitutedOut = state.substitutedOut.map((ids) => [...ids]) as [string[], string[]];
  if (!substitutedOut[teamIdx].includes(outId)) substitutedOut[teamIdx].push(outId);
  return { ...state, lineupOrder: lineup, rosterBench: bench, baseRunnerIds, substitutedOut };
};

export const substitutionEvent = (
  state: State,
  payload: { teamIdx: 0 | 1; kind: "batter"; lineupIdx: number; benchPlayerId: string },
  seq: number,
): PlayEvent | null =>
  derivePlayEvent(state, { type: "make_substitution", payload }, swapBatter(state, payload), seq);

/** More games than this without a kind of play means that it no longer happens. */
const MOST_GAMES = 30;

/**
 * Games starting at a seed, as many as it takes to see `count` of the plays a test is about. A
 * change to the odds deals every seed another game, which may have none of them.
 */
export const playUntil = (
  seed: number,
  { wanted, count }: { wanted: (event: PlayEvent) => boolean; count: number },
): PlayEvent[][] => {
  const games: PlayEvent[][] = [];
  let found = 0;
  while (found < count && games.length < MOST_GAMES) {
    const { events } = playGame(seed + games.length);
    found += events.filter(wanted).length;
    games.push(events);
  }
  return games;
};
