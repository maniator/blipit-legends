import * as React from "react";

import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import {
  BROADCAST_SPEED_STEPS,
  SPEED_BROADCAST_NORMAL,
  SPEED_NORMAL,
} from "@feat/gameplay/components/GameControls/constants";
import {
  GameProviderWrapper,
  useGameContext,
  useSimulationCommandReader,
  useSimulationEvents,
} from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { getRngState, restoreRng } from "@shared/utils/rng";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useAutoPlayScheduler } from "./useAutoPlayScheduler";
import { useGameAudio } from "./useGameAudio";
import { useGameRefs } from "./useGameRefs";
import { usePitchDispatch } from "./usePitchDispatch";

vi.mock("@feat/gameplay/utils/announce", () => ({
  playVictoryFanfare: vi.fn(),
  play7thInningStretch: vi.fn(),
}));

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

// Compare whole sessions through the actual command provider and scheduler.
// Only elapsed time, the renderer's lease completion and the manager's answer
// are supplied here. Rendering speed may change when the next pitch happens.
function play(seed: number, managerMode: boolean, speeds: readonly number[]) {
  restoreRng(seed);
  const pacer = new BroadcastPacer(
    () => Date.now(),
    () => false,
  );
  pacer.setReady(true);
  const { result, rerender, unmount } = renderHook(
    ({ speed, paused }) => {
      const state = useGameContext();
      const commands = useSimulationCommandReader()!;
      const { skipDecision } = useGameRefs(state);
      const { dispatch, dispatchLog, pendingDecision, gameOver, inning, atBat } = state;
      const handlePitch = usePitchDispatch({
        currentState: state,
        dispatch,
        dispatchLog,
        managerMode,
        managedTeam: 0,
        strategy: "balanced",
        skipDecision,
      });
      const presentationPacing = speed >= SPEED_BROADCAST_NORMAL ? pacer : undefined;
      const outcomePacing = speed === SPEED_NORMAL ? undefined : pacer;
      useGameAudio(inning, atBat, gameOver, dispatchLog, outcomePacing);
      useAutoPlayScheduler({
        gameStarted: true,
        pendingDecision,
        managerMode,
        gameOver,
        muted: true,
        speed,
        presentationPacing,
        paused,
        handlePitch,
        inning,
        atBat,
      });
      return { state, commands, events: useSimulationEvents() };
    },
    {
      initialProps: { speed: speeds[0], paused: false },
      wrapper: ({ children }) => (
        <React.StrictMode>
          <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
        </React.StrictMode>
      ),
    },
  );
  try {
    const initial = { ...createFreshGameState(["Away", "Home"]), gameInstanceId: "parity" };
    act(() => result.current.state.dispatch({ type: "restore_game", payload: initial }));
    const outcomes: SimulationOutcome[] = [];
    let decisions = 0;
    for (let tick = 0; tick < 2000 && !result.current.state.gameOver; tick++) {
      const { state, commands } = result.current;
      const before = commands.readLatest();
      const speed = speeds[tick % speeds.length];
      if (speeds.length > 1) {
        if (tick % 9 === 0) {
          for (const step of speeds) rerender({ speed: step, paused: true });
          act(() => {
            vi.advanceTimersByTime(36_000);
          });
          expect(commands.readLatest()).toBe(before);
        }
        rerender({ speed, paused: false });
      }
      if (before.pendingDecision) {
        act(() => {
          vi.advanceTimersByTime(40_000);
        });
        expect(commands.readLatest()).toBe(before);
        act(() => state.dispatch({ type: "skip_decision" }));
        decisions++;
      } else {
        if (speed >= SPEED_BROADCAST_NORMAL) {
          const key = String(tick);
          pacer.begin(key, 650, () => {
            throw new Error("unexpected lease timeout");
          });
          act(() => {
            vi.advanceTimersByTime(3500);
          });
          expect(commands.readLatest()).toBe(before);
          pacer.complete(key);
        }
        // Includes pacing polls and the optional muted half-inning pause.
        for (let i = 0; i < 12 && commands.readLatest() === before; i++) {
          act(() => {
            vi.advanceTimersToNextTimer();
          });
        }
        expect(commands.readLatest()).not.toBe(before);
      }
      for (const event of result.current.events) {
        expect(event.sequence).toBe(outcomes.length + 1);
        outcomes.push(event.outcome);
      }
    }
    const state = result.current.commands.readLatest();
    expect(state.gameOver).toBe(true);
    if (managerMode) expect(decisions).toBeGreaterThan(0);
    return { state, decisions, outcomes, rng: getRngState(), log: result.current.state.log };
  } finally {
    unmount();
  }
}

it.each([
  { seed: 272002, manager: true },
  { seed: 272003, manager: false },
])("preserves every pitch and decision across speeds for seed $seed", ({ seed, manager }) => {
  const baseline = play(seed, manager, [0]);
  for (const speed of BROADCAST_SPEED_STEPS.filter((step) => step > 0)) {
    expect(play(seed, manager, [speed])).toEqual(baseline);
  }
  expect(play(seed, manager, [...BROADCAST_SPEED_STEPS, SPEED_NORMAL])).toEqual(baseline);
});
