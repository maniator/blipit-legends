import * as React from "react";

import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import { announce } from "@feat/gameplay/utils/announce";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import type { State } from "./gameStateTypes";
import {
  GameProviderWrapper,
  useGameContext,
  useSimulationCommandReader,
  useSimulationEvents,
} from "./index";
import { createFreshGameState } from "./initialState";
import { resolvePitch } from "./pitchResolutionPipeline";
import reducer from "./reducer";

vi.mock("@feat/gameplay/utils/announce", () => ({ announce: vi.fn() }));

const StrictProvider = ({ children }: { children: React.ReactNode }) => (
  <React.StrictMode>
    <GameProviderWrapper>{children}</GameProviderWrapper>
  </React.StrictMode>
);

const fresh = (): State => ({ ...createFreshGameState(["Away", "Home"]), gameInstanceId: "test" });

beforeEach(() => vi.clearAllMocks());

it("executes commands and log effects exactly once even in StrictMode and batched renders", () => {
  const initial = fresh();
  const seed = 187332;
  let expected = initial;
  const log: string[] = [];
  const reduce = reducer((action) => {
    if (action.type === "log") log.unshift(action.payload);
  });
  restoreRng(seed);
  for (let tick = 0; tick < 2000 && !expected.gameOver; tick++) {
    resolvePitch({
      currentState: expected,
      effectiveStrategy: "balanced",
      onePitchMod: null,
      dispatch: (action) => {
        expected = reduce(expected, action);
      },
    });
  }
  expect(expected.gameOver).toBe(true);
  const expectedRng = getRngState();

  const { result } = renderHook(
    () => ({ game: useGameContext(), commands: useSimulationCommandReader()! }),
    { wrapper: StrictProvider },
  );
  restoreRng(seed);
  act(() => {
    result.current.game.dispatch({ type: "restore_game", payload: initial });
    // Many commands in a single React batch, with no intermediate renders.
    for (let tick = 0; tick < 2000 && !result.current.commands.readLatest().gameOver; tick++) {
      resolvePitch({
        currentState: result.current.commands.readLatest(),
        effectiveStrategy: "balanced",
        onePitchMod: null,
        dispatch: result.current.game.dispatch,
      });
    }
  });
  expect(result.current.commands.readLatest()).toEqual(expected);
  expect(result.current.game.log).toEqual(log);
  expect(getRngState()).toBe(expectedRng);
  expect(announce).toHaveBeenCalledTimes(log.length);
});

it("yields until the last pitch is published and old callbacks read current counts", () => {
  const { result } = renderHook(
    () => {
      const game = useGameContext();
      const commands = useSimulationCommandReader()!;
      const pitch = usePitchDispatch({
        dispatch: game.dispatch,
        currentState: game,
        managerMode: false,
        strategy: "balanced",
        managedTeam: 0,
        skipDecision: false,
        dispatchLog: game.dispatchLog,
      });
      return { game, commands, pitch };
    },
    { wrapper: StrictProvider },
  );
  restoreRng(42);
  const state = { ...fresh(), defensiveShiftOffered: true };
  act(() => result.current.game.dispatch({ type: "restore_game", payload: state }));
  const oldCallback = result.current.pitch;
  act(() => {
    oldCallback();
    const rngAfterFirst = getRngState();
    const pending = result.current.commands.readLatest();
    expect(pending.pitchKey).toBeGreaterThan(0);
    expect(result.current.commands.readForPitch()).toBeNull();
    // Deliberately attempt another scheduler callback before React commits.
    oldCallback();
    expect(result.current.commands.readLatest()).toBe(pending);
    expect(getRngState()).toBe(rngAfterFirst);
  });
  expect(result.current.commands.readForPitch()).not.toBeNull();
  const pitchKey = result.current.game.pitchKey;
  act(oldCallback);
  expect(result.current.game.pitchKey).toBeGreaterThan(pitchKey);
  // A callback captured long before a save was restored cannot consume RNG
  // after the command boundary says the newly restored game is finished.
  act(() =>
    result.current.game.dispatch({ type: "restore_game", payload: { ...state, gameOver: true } }),
  );
  const rngAtEnd = getRngState();
  act(oldCallback);
  expect(getRngState()).toBe(rngAtEnd);
});

it("publishes AI decisions and pitch events together in order without persisting or retaining unbounded history", () => {
  const { result } = renderHook(() => ({ game: useGameContext(), events: useSimulationEvents() }), {
    wrapper: StrictProvider,
  });
  const initial = { ...fresh(), rosterPitchers: [["a"], ["b", "c"]] as [string[], string[]] };
  act(() => {
    result.current.game.dispatch({ type: "restore_game", payload: initial });
    result.current.game.dispatch({
      type: "make_substitution",
      payload: { teamIdx: 1, kind: "pitcher", pitcherIdx: 1 },
    });
    result.current.game.dispatch({ type: "set_defensive_shift", payload: true });
    result.current.game.dispatch({
      type: "strike",
      payload: { swung: false, pitchType: "fastball" },
    });
  });
  expect(result.current.events.map((e) => e.outcome.kind)).toEqual([
    "substitution",
    "shift",
    "called-strike",
  ]);
  const latest = result.current.events.at(-1)!;
  expect(latest.before.activePitcherIdx[1]).toBe(1);
  expect(latest.before.defensiveShift).toBe(true);
  expect(Object.keys(result.current.game)).not.toContain("events");
  act(() => result.current.game.dispatch({ type: "foul" }));
  expect(result.current.events.map((e) => e.sequence)).toEqual([latest.sequence + 1]);
  act(() => {
    for (let i = 0; i < 30; i++) result.current.game.dispatch({ type: "foul" });
  });
  expect(result.current.events).toHaveLength(8);
  act(() => result.current.game.dispatch({ type: "restore_game", payload: initial }));
  expect(result.current.events).toEqual([]);
});

it("keeps canonical log messages but never speaks raw logs when typed commentary owns speech", () => {
  const { result } = renderHook(() => useGameContext(), {
    wrapper: ({ children }) => (
      <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
    ),
  });
  act(() => {
    result.current.dispatch({ type: "restore_game", payload: fresh() });
    result.current.dispatch({ type: "strike", payload: { swung: true, pitchType: "slider" } });
    result.current.dispatchLog({ type: "log", payload: "The manager: contextual decision." });
  });
  expect(result.current.log).toHaveLength(2);
  expect(result.current.log[0]).toBe("The manager: contextual decision.");
  expect(result.current.log[1]).toContain("Slider");
  expect(announce).not.toHaveBeenCalled();
});
