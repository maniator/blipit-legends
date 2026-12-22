import * as React from "react";

import type { GameAction, State } from "@feat/gameplay/context/index";
import { ZERO_MODS } from "@feat/gameplay/context/resolvePlayerMods";
import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import * as rngModule from "@shared/utils/rng";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeReducer, makeState } from "@test/testHelpers";

/** Runs the real reducer, skip tracking and pitch handler together, as GameControls does. */
const useManagedGame = (initial: State) => {
  const [{ reducer }] = React.useState(makeReducer);
  const [state, dispatch] = React.useReducer(reducer, initial);
  const { decisionSettled: skipDecision = false, stealNotOffered: newRunner } = state;
  const pitch = usePitchDispatch({
    dispatch,
    currentState: state,
    managerMode: true,
    strategy: "balanced",
    managedTeam: 0,
    skipDecision,
    newRunner,
  });
  const load = (saved: State) => dispatch({ type: "restore_game", payload: saved });
  return { state, dispatch, skipDecision, pitch, load };
};

// Runner on 2nd, 6th inning, tied: a bunt is offered at any low count with 0 or 1 out.
// The speed-neutral steal odds (60%) stay under the human offer threshold.
const buntState = () => makeState({ baseLayout: [0, 1, 0], inning: 6, atBat: 0 });

const setup = (initial: State = buntState()) => {
  const { result } = renderHook(() => useManagedGame(initial));
  const send = (action: GameAction) => act(() => result.current.dispatch(action));
  const pitch = () => act(() => result.current.pitch());
  return { result, send, pitch };
};

const offerAndSkip = (game: ReturnType<typeof setup>) => {
  game.pitch();
  expect(game.result.current.state.pendingDecision).toEqual({ kind: "bunt" });
  game.send({ type: "skip_decision" });
  expect(game.result.current.skipDecision).toBe(true);
};

describe("trackSettledDecision", () => {
  afterEach(() => vi.restoreAllMocks());

  it("does not skip decisions initially", () => {
    expect(setup().result.current.skipDecision).toBe(false);
  });

  it("keeps skipping for the rest of the at-bat as the count changes", () => {
    const game = setup();
    offerAndSkip(game);
    game.send({ type: "strike", payload: { swung: true } });
    expect(game.result.current.state.strikes).toBe(1);
    expect(game.result.current.skipDecision).toBe(true);
  });

  it("offers the next batter's decision when the last at-bat ended on its first pitch", () => {
    const game = setup();
    offerAndSkip(game);
    vi.spyOn(rngModule, "random").mockReturnValue(0.5);
    game.send({ type: "hit", payload: { battedBallType: "pop_up" } });
    expect(game.result.current.state).toMatchObject({ batterIndex: [1, 0], balls: 0, strikes: 0 });
    game.pitch();
    expect(game.result.current.state.pendingDecision).toEqual({ kind: "bunt" });
  });

  it("does not skip the next batter when the decision itself ended the at-bat", () => {
    const game = setup();
    game.pitch();
    vi.spyOn(rngModule, "random").mockReturnValue(0.5); // roll 50 → sacrifice bunt
    game.send({ type: "bunt_attempt", payload: { strategy: "balanced" } });
    expect(game.result.current.state.batterIndex).toEqual([1, 0]);
    expect(game.result.current.skipDecision).toBe(false);
  });

  it("offers a new pinch runner's steal once after the bunt was skipped", () => {
    const slow = { ...ZERO_MODS, speedMod: -20 };
    const fast = { ...ZERO_MODS, speedMod: 20 };
    const game = setup({
      ...buntState(),
      lineupOrder: [["b1", "slow", "b3"], []],
      rosterBench: [["fast"], []],
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["slow", null, null],
      resolvedMods: [{ slow, fast }, {}],
    });
    offerAndSkip(game);
    game.send({
      type: "make_substitution",
      payload: {
        teamIdx: 0,
        kind: "batter",
        lineupIdx: 1,
        benchPlayerId: "fast",
        runnerId: "slow",
      },
    } as GameAction);
    expect(game.result.current.state.baseRunnerIds[0]).toBe("fast");
    game.pitch();
    expect(game.result.current.state.pendingDecision).toMatchObject({ kind: "steal", base: 0 });
    game.send({ type: "skip_decision" });
    vi.spyOn(rngModule, "random").mockReturnValue(0.99);
    game.pitch();
    expect(game.result.current.state.pendingDecision).toBeNull();
  });

  it("offers decisions again when a loaded save restores the same at-bat", () => {
    const saved = buntState();
    const game = setup(saved);
    offerAndSkip(game);
    act(() => game.result.current.load(saved));
    expect(game.result.current.skipDecision).toBe(false);
    game.pitch();
    expect(game.result.current.state.pendingDecision).toEqual({ kind: "bunt" });
  });

  it("doesn't ask an answered decision again after a reload in the same at-bat", () => {
    const game = setup();
    offerAndSkip(game);
    const kept = JSON.parse(JSON.stringify(game.result.current.state)) as State;

    const reloaded = setup();
    act(() => reloaded.result.current.load(kept));
    vi.spyOn(rngModule, "random").mockReturnValue(0.99);
    reloaded.pitch();
    expect(reloaded.result.current.state.pendingDecision).toBeNull();
    expect(reloaded.result.current.state.pitchKey).toBeGreaterThan(kept.pitchKey);
  });
});
