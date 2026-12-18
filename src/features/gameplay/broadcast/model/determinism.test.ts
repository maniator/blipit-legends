import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import reducer from "@feat/gameplay/context/reducer";
import { observeReduction } from "@feat/gameplay/context/simulationEvents";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { expect, it } from "vitest";

import { fnv1a } from "@storage/hash";

import {
  createBroadcastSnapshot,
  deriveBroadcastPlay,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
} from "./index";

/** Actual reducer/pitch pipeline; optionally completely change the narration without touching events. */
function playGame(seed: number, broadcastEnabled: boolean, alternateNarration = false) {
  restoreRng(seed);
  let game: State = { ...createFreshGameState(["A", "B"]), gameInstanceId: "same-game" };
  let observed: ReturnType<typeof observeReduction> = {
    state: game,
    sequence: 0,
    latestEvent: null,
  };
  const log: string[] = [];
  const frameHashes: string[] = [];
  const events: string[] = [];
  const reduce = reducer((action) => {
    if (action.type === "log")
      log.unshift(
        alternateNarration
          ? `実況 changed ${log.length}: double play? caught stealing? `
          : action.payload,
      );
  });
  const dispatch = (action: GameAction) => {
    const previous = broadcastEnabled
      ? createBroadcastSnapshot(game, [], observed.latestEvent)
      : null;
    if (!broadcastEnabled) {
      game = reduce(game, action);
      return;
    }
    observed = observeReduction(reduce, observed, action);
    game = observed.state;
    const randomState = getRngState();
    const current = createBroadcastSnapshot(game, [], observed.latestEvent);
    const play = deriveBroadcastPlay(previous, current);
    if (play) {
      events.push(JSON.stringify(observed.latestEvent!.outcome));
      // Simulate arbitrary frame rates and dropped frames, not a fixed cadence.
      for (const progress of [0, 0.23, 0.527, 0.832, 1]) {
        const frame = sampleBroadcastPlay(play, progress);
        expect(frame.ball.every(Number.isFinite)).toBe(true);
        if (progress === 1) expect(frame).toEqual(sampleBroadcastIdle(current));
        frameHashes.push(fnv1a(JSON.stringify(frame)));
      }
    }
    expect(getRngState()).toBe(randomState);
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
  return { game, log, rng: getRngState(), events, frameHashes };
}

it.each([2, 271828, 1000000])(
  "preserves a complete seeded game (%s) and its typed presentation after all narration changes",
  (seed) => {
    const classic = playGame(seed, false);
    const broadcast = playGame(seed, true);
    const localized = playGame(seed, true, true);
    expect(broadcast.events.length).toBeGreaterThan(100);
    expect(broadcast.game).toEqual(classic.game);
    expect(broadcast.log).toEqual(classic.log);
    expect(broadcast.rng).toEqual(classic.rng);
    expect(localized.log).not.toEqual(classic.log);
    expect(localized.game).toEqual(classic.game);
    expect(localized.rng).toEqual(classic.rng);
    expect(localized.events).toEqual(broadcast.events);
    expect(localized.frameHashes).toEqual(broadcast.frameHashes);
  },
);

it("collects an event atomically with its before/after state and clears it on restore without persisting metadata", () => {
  const game = createFreshGameState(["A", "B"]);
  const reduce = reducer(() => {});
  const observed = { state: game, sequence: 0, latestEvent: null };
  const next = observeReduction(reduce, observed, {
    type: "strike",
    payload: { swung: true, pitchType: "slider" },
  });
  expect(next.latestEvent).toMatchObject({
    sequence: 1,
    outcome: { kind: "swinging-strike", pitchType: "slider", swung: true },
  });
  expect(next.latestEvent?.before).toBe(game);
  expect(next.latestEvent?.after).toBe(next.state);
  expect(Object.keys(next.state)).not.toContain("latestEvent");
  expect(Object.keys(next.state)).not.toContain("presentationEvent");
  const restored = observeReduction(reduce, next, { type: "restore_game", payload: game });
  expect(restored.latestEvent).toBeNull();
  expect(restored.sequence).toBe(1);
  const future = observeReduction(reduce, restored, {
    type: "foul",
    payload: { pitchType: "curveball" },
  });
  expect(future.latestEvent?.sequence).toBe(2);
});

it("reports contact pitch type as transient metadata without changing the saved hit payload or replay", () => {
  const game = createFreshGameState(["A", "B"]);
  restoreRng(791);
  let hit: GameAction | undefined;
  for (let attempts = 0; attempts < 100 && !hit; attempts++) {
    resolvePitch({
      currentState: game,
      effectiveStrategy: "balanced",
      onePitchMod: null,
      dispatch: (action) => {
        if (action.type === "hit") hit = action;
      },
    });
  }
  expect(hit?.presentation?.pitchType).toBeDefined();
  expect(Object.keys(hit!.payload as object).sort()).toEqual(["battedBallType", "strategy"]);
  const rng = getRngState()!;
  const reduce = reducer(() => {});
  const initial = { state: game, sequence: 0, latestEvent: null };
  const live = observeReduction(reduce, initial, hit!);
  expect(live.latestEvent?.outcome).toMatchObject({ pitchType: hit!.presentation!.pitchType });
  const liveRng = getRngState();
  // Persistence stores only the historical command shape, with no new metadata.
  restoreRng(rng);
  const restored = observeReduction(reduce, initial, { type: hit!.type, payload: hit!.payload });
  expect(restored.state).toEqual(live.state);
  expect(getRngState()).toBe(liveRng);
  expect(restored.latestEvent?.outcome.kind).toBe(live.latestEvent?.outcome.kind);
});
