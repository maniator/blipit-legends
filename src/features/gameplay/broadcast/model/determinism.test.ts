import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import reducer from "@feat/gameplay/context/reducer";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { expect, it } from "vitest";

import {
  createBroadcastSnapshot,
  deriveBroadcastPlay,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
} from "./index";

/** Simulates the same game through actual dispatch and resolution paths, with and without the presentation. */
function playGame(seed: number, broadcastEnabled: boolean) {
  restoreRng(seed);
  let game: State = { ...createFreshGameState(["A", "B"]), gameInstanceId: "same-game" };
  const log: string[] = [];
  const reduce = reducer((action) => {
    if (action.type === "log") log.unshift(action.payload);
  });
  let rendered = 0;
  const dispatch = (action: GameAction) => {
    const previous = broadcastEnabled ? createBroadcastSnapshot({ ...game, log }) : null;
    game = reduce(game, action);
    if (broadcastEnabled) {
      const randomState = getRngState();
      const current = createBroadcastSnapshot({ ...game, log });
      const play = deriveBroadcastPlay(previous, current);
      if (play) {
        // Simulate arbitrary frame rates and dropped frames, not a fixed cadence.
        for (const progress of [0, 0.23, 0.527, 0.832, 1]) {
          const frame = sampleBroadcastPlay(play, progress);
          expect(frame.ball.every(Number.isFinite)).toBe(true);
          if (progress === 1) expect(frame).toEqual(sampleBroadcastIdle(current));
        }
        rendered++;
      }
      expect(getRngState()).toBe(randomState);
    }
  };

  let ticks = 0;
  while (!game.gameOver && ++ticks < 2000) {
    if (game.pitchKey % 13 === 0 && game.baseLayout[0] && !game.baseLayout[1] && game.outs < 2) {
      dispatch({ type: "steal_attempt", payload: { successPct: 70, base: 0 } });
    } else if (game.pitchKey % 21 === 0 && game.baseLayout[1] && game.outs < 2) {
      dispatch({ type: "bunt_attempt" });
    } else if (game.pitchKey % 51 === 0 && !game.baseLayout[0] && game.outs === 2) {
      dispatch({ type: "intentional_walk" });
    } else {
      resolvePitch({
        currentState: game,
        effectiveStrategy: "balanced",
        onePitchMod: null,
        dispatch,
      });
    }
  }
  expect(game.gameOver).toBe(true);
  return { game, log, rng: getRngState(), rendered };
}

it.each([2, 271828, 1000000])(
  "produces the same complete seeded game (%s) with either view",
  (seed) => {
    const classic = playGame(seed, false);
    const broadcast = playGame(seed, true);
    expect(broadcast.rendered).toBeGreaterThan(100);
    expect(broadcast.game).toEqual(classic.game);
    expect(broadcast.log).toEqual(classic.log);
    expect(broadcast.rng).toEqual(classic.rng);
  },
);
