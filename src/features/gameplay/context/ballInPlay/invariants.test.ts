/** Rules of baseball and bookkeeping that must hold after every single play of whole games. */
import { Hit } from "@shared/constants/hitTypes";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import { metricsMatchup } from "@test/helpers/metricsTeams";
import type { SimulatedStep, SimulateGameOptions } from "@test/helpers/simulateGame";
import { simulateGame } from "@test/helpers/simulateGame";

import type { State } from "../gameStateTypes";
import { backfillRestoredState } from "../initialState";
import { resolvePitch } from "../pitchResolutionPipeline";
import reducerFactory from "../reducer";

const GAMES = 60;

const sum = (numbers: number[]): number => numbers.reduce((total, n) => total + (n ?? 0), 0);

const findNaN = (value: unknown, path = "state"): string | null => {
  if (typeof value === "number") return Number.isNaN(value) ? path : null;
  if (value === null || typeof value !== "object") return null;
  for (const [key, child] of Object.entries(value)) {
    const found = findNaN(child, `${path}.${key}`);
    if (found) return found;
  }
  return null;
};

/** What is wrong with the game after this step, in words. */
const problemsAfter = ({ before, action, after, logs }: SimulatedStep): string[] => {
  const problems: string[] = [];
  const check = (ok: boolean, problem: string): void => {
    if (!ok) problems.push(problem);
  };

  check(after.gameOver || after.outs < 3, "three outs and still batting");
  const runners = after.baseRunnerIds.filter((id) => id !== null);
  check(new Set(runners).size === runners.length, "one runner on two bases");
  after.baseLayout.forEach((occupied, base) => {
    if (after.baseRunnerIds[base] !== null) check(occupied === 1, `nobody on base ${base + 1}`);
  });
  if (action.type !== "hit") return problems;

  const ball = after.lastBattedBall!;
  check(ball.pitchKey === before.pitchKey, "the record belongs to another pitch");
  check(logs.length > 0, "a silent ball in play");
  check(Math.abs(ball.angle) <= 45, "a foul ball in play");

  const team = before.atBat;
  const runs = after.score[team] - before.score[team];
  const errors = after.errorLog.length - before.errorLog.length;
  check(errors === (ball.error ? 1 : 0), "the error log disagrees with the play");

  const completed =
    after.playLog.length + after.outLog.length - (before.playLog.length + before.outLog.length);
  check(completed === 1, `${completed} plate appearances from one ball in play`);

  const sideIsOut = after.atBat !== team || after.inning !== before.inning;
  if (sideIsOut && !ball.caught) check(runs === 0, "a run scored on a force for the third out");
  if (sideIsOut && ball.caught && before.outs === 2) check(runs === 0, "a run on a final fly out");

  if (!sideIsOut && !after.gameOver) {
    const onBase = (state: State): number => sum(state.baseLayout);
    const outs = after.outs - before.outs;
    check(
      onBase(before) + 1 === onBase(after) + runs + outs,
      "a runner appeared or vanished between bases",
    );
    before.baseRunnerIds.forEach((id, base) => {
      const now = id === null ? -1 : after.baseRunnerIds.indexOf(id);
      check(now === -1 || now >= base, `${id} ran backwards`);
    });
  }

  if (ball.fielder?.playerId) {
    const fielding = (1 - team) as 0 | 1;
    const onTheField = [
      ...before.lineupOrder[fielding],
      before.rosterPitchers[fielding][before.activePitcherIdx[fielding]],
    ];
    check(
      before.lineupOrder[fielding].length === 0 || onTheField.includes(ball.fielder.playerId),
      `${ball.fielder.playerId} fielded the ball from the bench`,
    );
  }
  return problems;
};

const setups: Array<[string, (game: number) => Omit<SimulateGameOptions, "seed">]> = [
  ["stock teams", () => ({})],
  ["custom teams", metricsMatchup],
];

describe.each(setups)("whole games with %s", (_name, setupFor) => {
  it("never break a rule", () => {
    for (let game = 0; game < GAMES; game++) {
      const seed = 50_000 + game;
      const { state } = simulateGame({
        ...setupFor(game),
        seed,
        onStep: (step) => {
          const problems = problemsAfter(step);
          if (problems.length > 0) {
            throw new Error(`Seed ${seed}, pitch ${step.before.pitchKey}: ${problems.join("; ")}`);
          }
        },
      });

      expect(findNaN(state)).toBeNull();
      for (const team of [0, 1] as const) {
        const pitchers = state.pitcherGameLog[(1 - team) as 0 | 1];
        const hits = state.playLog.filter((p) => p.team === team && p.event !== Hit.Walk);
        expect(sum(state.inningRuns[team])).toBe(state.score[team]);
        // Stock teams have no named pitchers to charge.
        if (pitchers.length > 0) {
          expect(sum(pitchers.map((p) => p.runsAllowed))).toBe(state.score[team]);
          expect(sum(pitchers.map((p) => p.hitsAllowed))).toBe(hits.length);
        }
        for (const { runsAllowed, unearnedRuns = 0 } of pitchers) {
          expect(unearnedRuns).toBeGreaterThanOrEqual(0);
          expect(unearnedRuns).toBeLessThanOrEqual(runsAllowed);
        }
      }
    }
  });

  it("play out the same way twice", () => {
    const play = () => {
      const { state, logs } = simulateGame({ ...setupFor(3), seed: 4242 });
      // Every game gets an ID of its own.
      return { state: { ...state, gameInstanceId: null }, logs };
    };
    expect(play()).toEqual(play());
  });
});

describe("saving in the middle of a game", () => {
  it("continues exactly as if it had never stopped", () => {
    let saved: { json: string; rng: number | null } | null = null;
    simulateGame({
      ...metricsMatchup(0),
      seed: 777,
      onStep: ({ action, after }) => {
        const midInning = after.inning >= 3 && after.outs > 0 && sum(after.baseLayout) > 0;
        if (!saved && action.type === "hit" && midInning) {
          saved = { json: JSON.stringify(after), rng: getRngState() };
        }
      },
    });
    const { json, rng } = saved!;

    const playOn = (state: State): State => {
      restoreRng(rng!);
      const reducer = reducerFactory(() => {});
      for (let pitch = 0; pitch < 150 && !state.gameOver; pitch++) {
        resolvePitch({
          currentState: state,
          effectiveStrategy: "balanced",
          onePitchMod: null,
          dispatch: (action) => {
            state = reducer(state, action);
          },
        });
      }
      return state;
    };
    const straight = playOn(JSON.parse(json) as State);
    const restored = playOn(backfillRestoredState(JSON.parse(json) as State));
    expect(restored).toEqual(straight);
    expect(restored.playLog.length).toBeGreaterThan(0);
  });
});
