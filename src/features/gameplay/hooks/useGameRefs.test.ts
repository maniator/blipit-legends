import * as React from "react";

import type { GameAction, State } from "@feat/gameplay/context/index";
import * as rngModule from "@shared/utils/rng";
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeReducer, makeState } from "@test/testHelpers";

import { useGameRefs } from "./useGameRefs";
import { usePitchDispatch } from "./usePitchDispatch";

/** Runs the real reducer, skip tracking and pitch handler together, as GameControls does. */
const useManagedGame = (initial: State) => {
  const [{ reducer }] = React.useState(makeReducer);
  const [state, dispatch] = React.useReducer(reducer, initial);
  const [loadCount, setLoadCount] = React.useState(0);
  const { skipDecision } = useGameRefs({ ...state, loadCount });
  const pitch = usePitchDispatch({
    dispatch,
    currentState: state,
    managerMode: true,
    strategy: "balanced",
    managedTeam: 0,
    skipDecision,
  });
  const load = (saved: State) => {
    dispatch({ type: "restore_game", payload: saved });
    setLoadCount((n) => n + 1);
  };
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

describe("useGameRefs", () => {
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

  it("offers decisions again when a loaded save restores the same at-bat", () => {
    const saved = buntState();
    const game = setup(saved);
    offerAndSkip(game);
    act(() => game.result.current.load(saved));
    expect(game.result.current.skipDecision).toBe(false);
    game.pitch();
    expect(game.result.current.state.pendingDecision).toEqual({ kind: "bunt" });
  });

  it("still offers tactical decisions after a challenge in the same at-bat", () => {
    const game = setup({
      ...buntState(),
      pendingDecision: {
        kind: "challenge",
        call: "strike",
        callNumber: 3,
        look: "close",
        missed: false,
        teamIdx: 0,
        challengesLeft: 2,
      },
    });
    game.send({ type: "skip_decision" });
    expect(game.result.current.state.strikes).toBe(1);
    expect(game.result.current.skipDecision).toBe(false);
    game.pitch();
    expect(game.result.current.state.pendingDecision).toEqual({ kind: "bunt" });
  });
});
