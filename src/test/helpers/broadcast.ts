import type { GameAction, PlayEvent, State } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import type { SimulationState } from "@feat/gameplay/context/playEvents";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import { reinitSeed } from "@shared/utils/rng";
import { generateRoster } from "@shared/utils/roster";
import { renderHook } from "@testing-library/react";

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
const OTHER_GAMES = Number(process.env.BROADCAST_SEED ?? 0);

/** Plays a full AI-vs-AI game through the production pitch-dispatch path. */
export const playGame = (
  seed: number,
  initial: State = makeMatchupState(),
  decisionValues = DEFAULT_MANAGER_DECISION_VALUES,
): PlayedGame => {
  reinitSeed((seed + OTHER_GAMES).toString(36));
  const log: string[] = [];
  const step = withPlayEvents(
    reducerFactory((a) => {
      if (a.type === "log") log.push(a.payload);
    }),
  );
  let sim: SimulationState = { game: initial, events: [], nextSeq: 1 };
  const events: PlayEvent[] = [];
  const actions: GameAction[] = [];
  const dispatch = (action: GameAction) => {
    const next = step(sim, action);
    if (next.nextSeq !== sim.nextSeq) events.push(next.events[next.events.length - 1]);
    actions.push(action);
    sim = next;
  };
  const { result, rerender, unmount } = renderHook(
    ({ state }: { state: State }) =>
      usePitchDispatch({
        dispatch,
        currentState: state,
        managerMode: false,
        strategy: "balanced",
        managedTeam: 0,
        skipDecision: false,
        decisionValues,
      }),
    { initialProps: { state: sim.game } },
  );
  for (let i = 0; i < 3000 && !sim.game.gameOver; i++) {
    result.current();
    rerender({ state: sim.game });
  }
  unmount();
  return { events, actions, final: sim.game, log };
};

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
