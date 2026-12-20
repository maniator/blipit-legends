import * as React from "react";

import { installNeuralRenderer } from "@feat/gameplay/broadcast/commentary/neural";
import * as pack from "@feat/gameplay/broadcast/commentary/pack/controller";
import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import { createBroadcastRenderer } from "@feat/gameplay/broadcast/renderer";
import type { GameAction } from "@feat/gameplay/context/gameStateTypes";
import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import * as announce from "@feat/gameplay/utils/announce";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue, makeState, mockRandom } from "@test/testHelpers";

import BroadcastCanvas, { type BroadcastCanvasProps } from "./BroadcastCanvas";

vi.mock("@feat/gameplay/broadcast/renderer", () => ({ createBroadcastRenderer: vi.fn() }));

const renderer = {
  setFrameOutput: vi.fn(),
  update: vi.fn(),
  skipPlay: vi.fn(),
  dispose: vi.fn(),
  setQuality: vi.fn(),
  setCamera: vi.fn(),
  setTimeOfDay: vi.fn(),
  setReducedMotion: vi.fn(),
};
const audio = {
  audience: vi.fn(),
  clearCues: vi.fn(),
  dispose: vi.fn(),
  setVolumes: vi.fn(),
  setPaused: vi.fn(),
  cue: vi.fn(),
};
const failure = vi.fn();
const props: BroadcastCanvasProps = {
  pacer: new BroadcastPacer(),
  quality: "automatic",
  camera: "automatic",
  playback: { speed: 700, paused: true },
  audio: { current: audio },
  customTeams: [],
  onFailure: failure,
};
const scene = (
  overrides: Partial<BroadcastCanvasProps> = {},
  context: Partial<ContextValue> = {},
) => (
  <GameContext.Provider value={makeContextValue(context)}>
    <BroadcastCanvas {...props} {...overrides} />
  </GameContext.Provider>
);

describe("BroadcastCanvas lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createBroadcastRenderer).mockResolvedValue(renderer);
  });

  it("disposes only the renderer and leaves the shared mixer alive for Classic", async () => {
    const { rerender, unmount } = render(scene());
    expect(screen.getByRole("status")).toHaveTextContent("Loading players and stadium");
    await waitFor(() =>
      expect(screen.getByTestId("broadcast-viewport")).toHaveAttribute("data-ready", "true"),
    );
    expect(renderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ play: null, paused: true }),
    );
    expect(audio.setVolumes).not.toHaveBeenCalled();
    const creation = vi.mocked(createBroadcastRenderer).mock.calls[0][0];
    creation.onCue?.("bat", { pan: 0.3 });
    expect(audio.cue).toHaveBeenCalledWith("bat", { pan: 0.3 });
    rerender(
      scene({
        quality: "low",
        camera: "free",
        lighting: "sunset",
        playback: { speed: 0, paused: false },
      }),
    );
    expect(renderer.setTimeOfDay).toHaveBeenLastCalledWith("sunset");
    expect(renderer.setQuality).toHaveBeenLastCalledWith("low");
    expect(renderer.setCamera).toHaveBeenLastCalledWith("free");
    expect(audio.setPaused).toHaveBeenLastCalledWith(true);
    expect(screen.getByText(/Drag to orbit/)).toBeVisible();
    expect(createBroadcastRenderer).toHaveBeenCalledTimes(1);
    unmount();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(audio.dispose).not.toHaveBeenCalled();
    expect(creation.signal?.aborted).toBe(true);
  });

  it("reports asset or capability errors without rethrowing from the render effect", async () => {
    const error = new Error("missing asset");
    vi.mocked(createBroadcastRenderer).mockRejectedValueOnce(error);
    render(scene());
    await waitFor(() => expect(failure).toHaveBeenCalledWith(error));
  });

  it("connects and releases a floating picture without remounting the renderer", async () => {
    const capture = vi.fn();
    const { rerender } = render(scene({ frameOutput: capture }));
    await waitFor(() => expect(renderer.setFrameOutput).toHaveBeenCalledWith(capture));
    rerender(scene());
    expect(renderer.setFrameOutput).toHaveBeenLastCalledWith(undefined);
    expect(createBroadcastRenderer).toHaveBeenCalledTimes(1);
    expect(renderer.dispose).not.toHaveBeenCalled();
  });

  it("disposes an asynchronously loaded renderer after the view has been unmounted", async () => {
    let resolve: (value: typeof renderer) => void = () => {};
    vi.mocked(createBroadcastRenderer).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { unmount } = render(scene());
    unmount();
    await act(async () => resolve(renderer));
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });

  it("reports unavailable fullscreen in the accessible status area", async () => {
    render(scene());
    await waitFor(() => expect(screen.getByTestId("broadcast-fullscreen")).toBeEnabled());
    const viewport = screen.getByTestId("broadcast-viewport");
    Object.defineProperty(viewport, "requestFullscreen", { value: undefined });
    fireEvent.click(screen.getByTestId("broadcast-fullscreen"));
    expect(await screen.findByText("Fullscreen is unavailable on this device.")).toBeVisible();
  });
  it("keeps the decision host and field together in fullscreen", async () => {
    const onManagerControls = vi.fn();
    const { rerender } = render(scene({ onManagerControls }));
    await waitFor(() => expect(screen.getByTestId("broadcast-fullscreen")).toBeEnabled());
    const viewport = screen.getByTestId("broadcast-viewport");
    const initialElement = Object.getOwnPropertyDescriptor(document, "fullscreenElement");
    const initialExit = Object.getOwnPropertyDescriptor(document, "exitFullscreen");
    const exit = vi.fn().mockResolvedValue(undefined);
    try {
      Object.defineProperty(document, "fullscreenElement", { configurable: true, value: viewport });
      Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exit });
      fireEvent(document, new Event("fullscreenchange"));
      rerender(scene({ onManagerControls }, { pendingDecision: { kind: "bunt" } }));
      expect(exit).not.toHaveBeenCalled();
      expect(viewport).toContainElement(onManagerControls.mock.calls.at(-1)?.[0]);
      expect(screen.getByRole("button", { name: "Exit fullscreen" })).toBeEnabled();
    } finally {
      if (initialElement) Object.defineProperty(document, "fullscreenElement", initialElement);
      else Reflect.deleteProperty(document, "fullscreenElement");
      if (initialExit) Object.defineProperty(document, "exitFullscreen", initialExit);
      else Reflect.deleteProperty(document, "exitFullscreen");
    }
  });
});

// Exercise the real command provider: the renderer is mocked, but event
// identity, before/after snapshots and canonical simulation state are genuine.
async function playbackHarness(speed = 6500, paused = false) {
  let dispatch: (action: GameAction) => void = () => {
    throw new Error("Provider not mounted");
  };
  let addLog: (message: string) => void = () => {
    throw new Error("Provider not mounted");
  };
  let now = 0;
  const pacer = new BroadcastPacer(
    () => now,
    () => false,
  );
  const onPresentedState = vi.fn();
  const frameOutput = vi.fn();
  const Harness = () => {
    const game = useGameContext();
    dispatch = game.dispatch;
    addLog = (message) => game.dispatchLog({ type: "log", payload: message });
    return (
      <BroadcastCanvas
        {...props}
        pacer={pacer}
        playback={{ speed, paused }}
        onPresentedState={onPresentedState}
        frameOutput={frameOutput}
      />
    );
  };
  const view = render(
    <GameProviderWrapper typedCommentary>
      <Harness />
    </GameProviderWrapper>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("broadcast-viewport")).toHaveAttribute("data-ready", "true"),
  );
  const initial = makeState({
    gameInstanceId: "playback-test",
    balls: 2,
    strikes: 0,
    inning: 5,
    pitchKey: 18,
    score: [2, 1],
    inningRuns: [[2], [1]],
    pitcherPitchCount: [42, 50],
  });
  act(() => dispatch({ type: "restore_game", payload: initial }));
  const creation = vi.mocked(createBroadcastRenderer).mock.calls[0][0];
  const playKey = () => renderer.update.mock.calls.at(-1)?.[0].play?.eventKey as string;
  const scorebug = () => within(screen.getByRole("region", { name: "Broadcast scoreboard" }));
  const count = (strikes: number) =>
    scorebug().getByLabelText(strikes === 1 ? "2 balls, 1 strike" : `2 balls, ${strikes} strikes`);
  const strike = () =>
    act(() => dispatch({ type: "strike", payload: { swung: false, pitchType: "curveball" } }));
  return {
    ...view,
    pacer,
    reopen: () =>
      view.rerender(
        <GameProviderWrapper typedCommentary>
          <Harness key="reopened" />
        </GameProviderWrapper>,
      ),
    advance: (ms: number) => {
      now += ms;
    },
    creation,
    onPresentedState,
    frameOutput,
    scorebug,
    count,
    strike,
    homer: () => {
      const roll = mockRandom(0.95);
      try {
        act(() => dispatch({ type: "hit", payload: { battedBallType: "deep_fly" } }));
      } finally {
        roll.mockRestore();
      }
    },
    playKey,
    dispatch,
    addLog,
    initial,
  };
}

describe("BroadcastCanvas presentation boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createBroadcastRenderer).mockResolvedValue(renderer);
  });

  it("reopens on the current hitter after an earlier plate appearance without repeating its result", async () => {
    const { strike, scorebug, reopen, creation, playKey } = await playbackHarness(6500, true);
    strike();
    strike();
    strike();
    act(() => creation.onOutcomePresented?.(playKey()));
    expect(scorebug().getByRole("group", { name: "Upcoming matchup" })).toBeVisible();
    expect(scorebug().getByLabelText("Next batter: First Baseman")).toBeVisible();
    reopen();
    await waitFor(() =>
      expect(screen.getByTestId("broadcast-viewport")).toHaveAttribute("data-ready", "true"),
    );
    expect(scorebug().getByRole("group", { name: "Current matchup" })).toHaveTextContent(
      "53 pitches",
    );
    expect(scorebug().getByLabelText("Batter: First Baseman")).toBeVisible();
    expect(scorebug().queryByText("NEXT")).toBeNull();
    expect(renderer.update.mock.calls.at(-1)?.[0].play).toBeNull();
    strike();
    expect(playKey()).toBeTruthy();
  });

  it("introduces the active player by name on entry and keeps the matchup through the rest", async () => {
    const pa = vi.spyOn(announce, "callWalkup").mockImplementation(() => {});
    let notify = () => {};
    const subscribe = vi.spyOn(pack, "subscribePack").mockImplementation((listener) => {
      notify = listener;
      return () => {};
    });
    let remove: (() => void) | undefined;
    try {
      const { creation, dispatch, initial, strike, playKey, scorebug, pacer } =
        await playbackHarness();
      act(() =>
        dispatch({
          type: "restore_game",
          payload: {
            ...initial,
            strikes: 2,
            outs: 0,
            atBat: 0,
            batterIndex: [0, 0],
            lineupOrder: [["one", "two", "three"], []],
            playerOverrides: [{ two: { nickname: "Ada Harper" } }, {}],
          },
        }),
      );
      strike();
      const key = playKey();
      expect(renderer.update.mock.lastCall?.[0].transition.kind).toBe("next-batter");
      // A cached voice pack may finish opening after the walk-up was planned.
      const renderPA = vi.fn(async () => ({
        samples: new Float32Array(7200).fill(0.1),
        sampleRate: 24000,
      }));
      await act(async () => {
        remove = installNeuralRenderer(renderPA);
        notify();
      });
      expect(renderPA).toHaveBeenCalledWith(
        expect.objectContaining({ pa: true, text: expect.stringContaining("Ada Harper") }),
      );
      expect(pa).not.toHaveBeenCalled();
      act(() => creation.onOutcomePresented?.(key));
      act(() => creation.onTransition?.({ kind: "next-batter", phase: "leaving", progress: 0 }));
      expect(pa).not.toHaveBeenCalled();
      expect(scorebug().getByLabelText("Next batter: Ada Harper")).toBeVisible();
      act(() => creation.onTransition?.({ kind: "next-batter", phase: "entering", progress: 0 }));
      expect(scorebug().getByLabelText("Batter: Ada Harper")).toBeVisible();
      expect(pa).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          text: expect.stringContaining("Ada Harper"),
          name: "Ada Harper",
        }),
        expect.any(Number),
        1250,
      );
      expect(pa.mock.calls[0][1]).toBeGreaterThanOrEqual(6675);
      expect(pacer.canAdvance()).toBe(false);
      act(() => {
        creation.onTransition?.();
        creation.onPlayComplete?.(key);
      });
      expect(
        scorebug().getByRole("group", { name: "Contextual broadcast graphic" }),
      ).toHaveTextContent(/Matchup/i);
      expect(pa).toHaveBeenCalledOnce();
    } finally {
      remove?.();
      subscribe.mockRestore();
      pa.mockRestore();
    }
  });

  it.each([true, false])(
    "reserves the optional inning wrap for an audible crowd reply (%s)",
    async (audible) => {
      const wrap = vi.spyOn(announce, "callInningBreak").mockImplementation(() => {});
      try {
        const { creation, strike, playKey, dispatch, initial } = await playbackHarness();
        act(() =>
          dispatch({
            type: "restore_game",
            payload: { ...initial, atBat: 1, inning: 2, outs: 2, strikes: 2 },
          }),
        );
        strike();
        act(() => creation.onOutcomePresented?.(playKey()));
        audio.audience.mockReturnValue({ ready: 1, clap: 0.6, cheer: 0, audible });
        act(() =>
          creation.onTransition?.({ kind: "changeover", phase: "entertainment", progress: 0 }),
        );
        expect(wrap).toHaveBeenCalledTimes(audible ? 0 : 1);
        if (!audible) expect(wrap).toHaveBeenCalledWith(2, 1);
      } finally {
        audio.audience.mockReset();
        wrap.mockRestore();
      }
    },
  );

  it("ends the stadium bed once the last out has been presented and reopens it for a new game", async () => {
    const { creation, strike, playKey, dispatch, initial } = await playbackHarness();
    act(() =>
      dispatch({
        type: "restore_game",
        payload: { ...initial, atBat: 1, inning: 9, outs: 2, strikes: 2 },
      }),
    );
    audio.setPaused.mockClear();
    strike();
    expect(audio.setPaused.mock.calls.some(([paused]) => paused)).toBe(false);
    expect(audio.setPaused).toHaveBeenLastCalledWith(false);
    act(() => creation.onPlayComplete?.(playKey()));
    expect(audio.setPaused).toHaveBeenLastCalledWith(true, { finishCues: true });
    act(() => dispatch({ type: "restore_game", payload: initial }));
    expect(audio.setPaused).toHaveBeenLastCalledWith(false);
  });

  it("permits the final cue of a manual pitch to finish during the return to pause", async () => {
    const { creation, strike, playKey } = await playbackHarness(6500, true);
    audio.setPaused.mockClear();
    strike();
    expect(audio.setPaused.mock.calls.some(([paused]) => paused)).toBe(false);
    expect(audio.setPaused).toHaveBeenLastCalledWith(false);
    act(() => creation.onPlayComplete?.(playKey()));
    expect(audio.setPaused).toHaveBeenLastCalledWith(true, { finishCues: true });
  });

  it("holds count, graphics and commentary until the matching outcome frame, then waits for completion", async () => {
    const { pacer, creation, onPresentedState, count, scorebug, strike, playKey } =
      await playbackHarness();
    expect(count(0)).toBeVisible();
    strike();
    const key = playKey();
    expect(key).toBeTruthy();
    expect(count(0)).toBeVisible();
    expect(scorebug().queryByLabelText("2 balls, 1 strike")).not.toBeInTheDocument();
    expect(
      scorebug().getByRole("group", { name: "Contextual broadcast graphic" }),
    ).not.toHaveTextContent("Called strike");
    expect(onPresentedState.mock.calls.at(-1)?.[0]).toMatchObject({
      balls: 2,
      strikes: 0,
      pitcherPitchCount: [42, 50],
    });
    const spoken = vi.fn();
    pacer.waitForOutcome(key, spoken);
    act(() => creation.onResultVisible?.(key));
    act(() => creation.onOutcomePresented?.("older:1"));
    expect(spoken).not.toHaveBeenCalled();
    expect(count(0)).toBeVisible();
    act(() => creation.onOutcomePresented?.(key));
    expect(spoken).toHaveBeenCalledExactlyOnceWith(false);
    expect(count(1)).toBeVisible();
    expect(
      scorebug().getByRole("group", { name: "Contextual broadcast graphic" }),
    ).toHaveTextContent("Called strike");
    expect(onPresentedState.mock.calls.at(-1)?.[0]).toBeNull();
    expect(pacer.remaining()).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Skip current play" })).toBeVisible();
    act(() => creation.onPlayComplete?.(key));
    expect(screen.queryByRole("button", { name: "Skip current play" })).not.toBeInTheDocument();
    expect(spoken).toHaveBeenCalledTimes(1);
  });

  it("budgets the PA from the first visible entrance after the stretch", async () => {
    const pa = vi.spyOn(announce, "callWalkup").mockImplementation(() => {});
    try {
      const { dispatch, initial, creation, playKey } = await playbackHarness();
      act(() =>
        dispatch({
          type: "restore_game",
          payload: {
            ...initial,
            inning: 7,
            atBat: 0,
            outs: 2,
            lineupOrder: [["one"], ["two"]],
            playerOverrides: [{}, { two: { nickname: "Lee Hunt" } }],
          },
        }),
      );
      act(() => dispatch({ type: "hit", payload: { battedBallType: "pop_up" } }));
      act(() => creation.onOutcomePresented?.(playKey()));
      act(() => creation.onTransition?.({ kind: "changeover", phase: "entering", progress: 0.04 }));
      expect(pa).toHaveBeenCalledOnce();
      expect(pa.mock.calls[0][0]?.name).toBe("Lee Hunt");
      expect(pa.mock.calls[0][1]).toBeCloseTo(18000 * 0.23 * 0.96);
      expect(pa.mock.calls[0][2]).toBe(0);
    } finally {
      pa.mockRestore();
    }
  });

  it("reports the force on the live and floating views without releasing the advancing runner early", async () => {
    const { dispatch, initial, creation, playKey, pacer, scorebug, frameOutput } =
      await playbackHarness();
    act(() =>
      dispatch({
        type: "restore_game",
        payload: {
          ...initial,
          inning: 7,
          atBat: 0,
          outs: 0,
          baseLayout: [1, 1, 0],
          baseRunnerIds: ["first", "second", null],
        },
      }),
    );
    const roll = mockRandom(0.5);
    try {
      act(() => dispatch({ type: "bunt_attempt", payload: { strategy: "balanced" } }));
    } finally {
      roll.mockRestore();
    }
    const key = playKey();
    const spoken = vi.fn();
    pacer.waitForOutcome(key, spoken);
    const { before, after } = renderer.update.mock.calls.at(-1)?.[0].play;
    act(() => creation.onResultVisible?.(key));
    expect(scorebug().getByText("Out at first")).toBeVisible();
    expect(spoken).not.toHaveBeenCalled();
    const send = renderer.setFrameOutput.mock.lastCall?.[0];
    const canvas = document.createElement("canvas");
    send(canvas, before);
    expect(frameOutput.mock.lastCall?.[1]).toMatchObject({
      outs: 1,
      liveResult: { title: "Out at first" },
    });
    send(canvas, after);
    expect(frameOutput.mock.lastCall?.[1]).toBe(after);
    act(() => creation.onOutcomePresented?.(key));
    expect(spoken).toHaveBeenCalledExactlyOnceWith(false);
    expect(scorebug().queryByText("Out at first")).toBeNull();
    expect(scorebug().getByLabelText("Base occupancy")).toBeVisible();
  });
  it("calls the third out on possession without showing the next half during the recovery", async () => {
    const { dispatch, initial, scorebug, creation, playKey, pacer, onPresentedState, frameOutput } =
      await playbackHarness(6500);
    act(() =>
      dispatch({
        type: "restore_game",
        payload: {
          ...initial,
          atBat: 0,
          outs: 2,
          lineupOrder: [["one", "two"], ["three"]],
          playerOverrides: [
            { one: { nickname: "Lucas Vaughn" } },
            { three: { nickname: "Marcus Rivera" } },
          ],
        },
      }),
    );
    act(() => dispatch({ type: "hit", payload: { battedBallType: "pop_up" } }));
    const key = playKey();
    const spoken = vi.fn();
    pacer.waitForOutcome(key, spoken);
    expect(scorebug().getByText("2 OUTS")).toBeVisible();
    expect(scorebug().queryByText("Third out")).not.toBeInTheDocument();
    act(() => creation.onResultVisible?.(key));
    expect(spoken).toHaveBeenCalledExactlyOnceWith(false);
    expect(scorebug().getByText("3 OUTS")).toBeVisible();
    expect(scorebug().getByText("Third out")).toBeVisible();
    expect(scorebug().getByLabelText("Batter: Lucas Vaughn")).toBeVisible();
    expect(scorebug().getByText("51 pitches")).toBeVisible();
    expect(scorebug().getByLabelText("Top of inning 5")).toBeVisible();
    expect(scorebug().queryByLabelText("Base occupancy")).not.toBeInTheDocument();
    const { before, after } = renderer.update.mock.lastCall?.[0].play;
    const canvas = document.createElement("canvas");
    for (const phase of ["leaving", "entertainment", "entering"] as const) {
      act(() => creation.onTransition?.({ kind: "changeover", phase, progress: 0.5 }));
      expect(scorebug().getByText("3 OUTS")).toBeVisible();
      expect(scorebug().getByLabelText("Top of inning 5")).toBeVisible();
      expect(scorebug().getByLabelText("Contextual broadcast graphic")).toHaveTextContent(
        /Mid 5.*due up/i,
      );
      const send = renderer.setFrameOutput.mock.lastCall?.[0];
      send(canvas, before);
      expect(frameOutput.mock.lastCall?.[1]).toMatchObject({
        inning: 5,
        atBat: 0,
        outs: 3,
        liveResult: { label: "Mid 5" },
      });
      send(canvas, after);
      expect(frameOutput.mock.lastCall?.[1]).toBe(after);
    }
    act(() => creation.onTransition?.());
    expect(onPresentedState.mock.calls.at(-1)?.[0]).not.toBeNull();
    expect(pacer.canAdvance()).toBe(false);
    act(() => creation.onOutcomePresented?.(key));
    expect(scorebug().getByLabelText("Bottom of inning 5")).toBeVisible();
    expect(scorebug().getByText("42 pitches")).toBeVisible();
    expect(spoken).toHaveBeenCalledTimes(1);
  });

  it("changes only the live scoreboard at the fence and holds the hitter through the trot", async () => {
    const {
      dispatch,
      initial,
      scorebug,
      onPresentedState,
      frameOutput,
      creation,
      pacer,
      homer,
      playKey,
    } = await playbackHarness();
    act(() =>
      dispatch({
        type: "restore_game",
        payload: {
          ...initial,
          atBat: 0,
          strikes: 1,
          outs: 2,
          lineupOrder: [["one", "two"], []],
          playerOverrides: [
            { one: { nickname: "Bryce Long" }, two: { nickname: "Lucas Vaughn" } },
            {},
          ],
          baseLayout: [0, 1, 1],
          baseRunnerIds: [null, "runner2", "runner3"],
        },
      }),
    );
    homer();
    const key = playKey();
    const { before, after } = renderer.update.mock.lastCall?.[0].play;
    const spoken = vi.fn();
    pacer.waitForOutcome(key, spoken);
    act(() => creation.onResultVisible?.("older:1"));
    expect(spoken).not.toHaveBeenCalled();
    expect(scorebug().getByLabelText("2 balls, 1 strike")).toBeVisible();
    expect(scorebug().getByLabelText("Away: Away, 2 runs")).toBeVisible();
    expect(scorebug().queryByText("Home run")).not.toBeInTheDocument();
    expect(onPresentedState.mock.lastCall?.[0]).toMatchObject({
      score: [2, 1],
      baseLayout: [0, 1, 1],
    });
    fireEvent.click(scorebug().getByLabelText("Scoreboard details"));
    expect(scorebug().getByLabelText("Baserunners")).toBeVisible();
    act(() => creation.onResultVisible?.(key));
    act(() => creation.onResultVisible?.(key));
    expect(spoken).toHaveBeenCalledExactlyOnceWith(false);
    expect(scorebug().getByLabelText("Away: Away, 5 runs")).toBeVisible();
    expect(scorebug().getByLabelText("Batter: Bryce Long")).toBeVisible();
    expect(scorebug().getByLabelText("Contextual broadcast graphic")).toHaveTextContent(
      /Home run.*3 runs score.*Bryce Long/,
    );
    expect(scorebug().queryByLabelText(/balls|Base occupancy|Baserunners|Lucas Vaughn/)).toBeNull();
    expect(onPresentedState.mock.lastCall?.[0]).toMatchObject({
      score: [5, 1],
      baseLayout: [0, 0, 0],
      gameOver: false,
      batterIndex: initial.batterIndex,
    });
    const send = renderer.setFrameOutput.mock.lastCall?.[0];
    const canvas = document.createElement("canvas");
    send(canvas, before);
    expect(frameOutput.mock.lastCall?.[1]).toMatchObject({
      score: [5, 1],
      liveResult: { title: "3 runs score" },
    });
    send(canvas, after);
    expect(frameOutput.mock.lastCall?.[1]).toBe(after);
    act(() => creation.onOutcomePresented?.(key));
    act(() => creation.onResultVisible?.(key));
    expect(scorebug().getByLabelText("Next batter: Lucas Vaughn")).toBeVisible();
    expect(scorebug().getByText("NEXT")).toBeVisible();
    expect(scorebug().getByLabelText("0 balls, 0 strikes")).toBeVisible();
    expect(onPresentedState.mock.lastCall?.[0]).toBeNull();
    expect(renderer.setFrameOutput).toHaveBeenLastCalledWith(frameOutput);
    expect(spoken).toHaveBeenCalledTimes(1);
  });

  it.each([2200, 6500, 9000])(
    "keeps the stadium bed uninterrupted through a winning pitch at %d until the scene ends",
    async (speed) => {
      const { dispatch, initial, creation, playKey, homer } = await playbackHarness(speed);
      act(() =>
        dispatch({
          type: "restore_game",
          payload: {
            ...initial,
            inning: 9,
            atBat: 1,
            baseLayout: [0, 1, 0],
            baseRunnerIds: [null, "runner", null],
          },
        }),
      );
      audio.setPaused.mockClear();
      homer();
      const key = playKey();
      expect(renderer.update.mock.lastCall?.[0].play.walkOff).toBe(true);
      act(() => creation.onResultVisible?.(key));
      act(() => creation.onOutcomePresented?.(key));
      act(() => creation.onPlayComplete?.("older-play"));
      // A transient pause followed by a resume also restarts both loops.
      expect(audio.setPaused.mock.calls.some(([paused]) => paused)).toBe(false);
      expect(audio.setPaused).toHaveBeenLastCalledWith(false);
      audio.setPaused.mockClear();
      act(() => creation.onPlayComplete?.(key));
      expect(audio.setPaused).toHaveBeenCalledExactlyOnceWith(true, { finishCues: true });
    },
  );

  it("shows the slam without the walk-off or final graphic until settlement", async () => {
    const { dispatch, initial, scorebug, creation, onPresentedState, playKey, homer } =
      await playbackHarness();
    act(() =>
      dispatch({
        type: "restore_game",
        payload: {
          ...initial,
          inning: 9,
          atBat: 1,
          baseLayout: [1, 1, 1],
          baseRunnerIds: ["first", "second", "third"],
        },
      }),
    );
    homer();
    const key = playKey();
    expect(scorebug().queryByText("Grand slam")).toBeNull();
    act(() => creation.onResultVisible?.(key));
    expect(scorebug().getByLabelText("Home: Home, 5 runs")).toBeVisible();
    expect(scorebug().getByLabelText("Bottom of inning 9")).toBeVisible();
    expect(scorebug().getByLabelText("Contextual broadcast graphic")).toHaveTextContent(
      /Grand slam.*4 runs score/,
    );
    expect(scorebug().queryByText(/final|walk-off/i)).toBeNull();
    const held = onPresentedState.mock.lastCall?.[0];
    expect(held).toMatchObject({ score: [2, 5], gameOver: false, inning: 9, atBat: 1 });
    expect(held?.inningRuns[1][8]).toBe(4);
    act(() => creation.onOutcomePresented?.(key));
    expect(scorebug().getByText("FINAL")).toBeVisible();
    expect(scorebug().getByText(/Walk-off/)).toBeVisible();
  });

  it("does not expose a winning run, FINAL graphic or fresh log until the actual walk-off frame", async () => {
    const { dispatch, addLog, initial, scorebug, onPresentedState, creation, playKey, pacer } =
      await playbackHarness();
    act(() => {
      dispatch({
        type: "restore_game",
        payload: {
          ...initial,
          inning: 9,
          atBat: 1,
          score: [2, 2],
          inningRuns: [[2], [2]],
          baseLayout: [1, 1, 1],
          baseRunnerIds: ["runner1", "runner2", "runner3"],
        },
      });
      addLog("Earlier canonical event");
    });
    const teamLabel = initial.teamLabels[1];
    expect(scorebug().getByLabelText(`Home: ${teamLabel}, 2 runs`)).toBeVisible();
    act(() => dispatch({ type: "intentional_walk" }));
    const key = playKey();
    expect(key).toBeTruthy();
    expect(scorebug().getByLabelText(`Home: ${teamLabel}, 2 runs`)).toBeVisible();
    expect(scorebug().queryByText("FINAL")).not.toBeInTheDocument();
    expect(onPresentedState.mock.calls.at(-1)?.[0]).toMatchObject({
      score: [2, 2],
      gameOver: false,
    });
    expect(onPresentedState.mock.calls.at(-1)?.[1]).toEqual(["Earlier canonical event"]);
    const speak = vi.fn();
    pacer.waitForOutcome(key, speak);
    expect(speak).not.toHaveBeenCalled();
    act(() => creation.onOutcomePresented?.(key));
    expect(scorebug().getByLabelText(`Home: ${teamLabel}, 3 runs`)).toBeVisible();
    expect(scorebug().getByText("FINAL", { exact: true })).toBeVisible();
    expect(
      scorebug().getByRole("group", { name: "Contextual broadcast graphic" }),
    ).toHaveTextContent("Walk-off");
    expect(speak).toHaveBeenCalledExactlyOnceWith(false);
    expect(onPresentedState.mock.calls.at(-1)?.[0]).toBeNull();
  });

  it.each([2200, 6500, 9000])(
    "skip at %d ms cancels cues but holds the result until the settled frame",
    async (speed) => {
      const { pacer, creation, count, strike, playKey } = await playbackHarness(speed);
      strike();
      const key = playKey();
      const spoken = vi.fn();
      pacer.waitForOutcome(key, spoken);
      fireEvent.click(screen.getByRole("button", { name: "Skip current play" }));
      expect(renderer.skipPlay).toHaveBeenCalledTimes(1);
      expect(audio.clearCues).toHaveBeenCalledTimes(1);
      expect(count(0)).toBeVisible();
      expect(spoken).not.toHaveBeenCalled();
      expect(pacer.remaining()).toBeGreaterThan(0);
      act(() => creation.onOutcomePresented?.(key));
      expect(spoken).toHaveBeenCalledExactlyOnceWith(true);
      expect(count(1)).toBeVisible();
      act(() => creation.onPlayComplete?.(key));
      expect(pacer.remaining()).toBe(0);
      expect(screen.queryByRole("button", { name: "Skip current play" })).not.toBeInTheDocument();
    },
  );

  it("holds a Fast call through slow frames and cancels it if the next event overtakes it", async () => {
    const { pacer, creation, count, strike, playKey, advance } = await playbackHarness(2200);
    strike();
    const first = playKey();
    const skipped = vi.fn();
    pacer.waitForOutcome(first, skipped);
    advance(2250);
    expect(skipped).not.toHaveBeenCalled();
    expect(count(0)).toBeVisible();
    strike();
    const second = playKey();
    const spoken = vi.fn();
    pacer.waitForOutcome(second, spoken);
    act(() => creation.onOutcomePresented?.(first));
    expect(skipped).not.toHaveBeenCalled();
    expect(spoken).not.toHaveBeenCalled();
    expect(count(1)).toBeVisible();
    act(() => creation.onOutcomePresented?.(second));
    expect(spoken).toHaveBeenCalledExactlyOnceWith(false);
    expect(count(2)).toBeVisible();
  });

  it("ignores an older completion after a newer play or restore and never replays old commentary", async () => {
    const { pacer, creation, count, strike, playKey, dispatch, initial } = await playbackHarness();
    strike();
    const first = playKey();
    const oldSpeech = vi.fn();
    pacer.waitForOutcome(first, oldSpeech);
    strike();
    const second = playKey();
    expect(second).not.toBe(first);
    expect(count(1)).toBeVisible();
    const newSpeech = vi.fn();
    pacer.waitForOutcome(second, newSpeech);
    act(() => {
      creation.onOutcomePresented?.(first);
      creation.onPlayComplete?.(first);
    });
    expect(count(1)).toBeVisible();
    expect(oldSpeech).not.toHaveBeenCalled();
    expect(newSpeech).not.toHaveBeenCalled();
    act(() => dispatch({ type: "restore_game", payload: initial }));
    expect(count(0)).toBeVisible();
    expect(renderer.update.mock.calls.at(-1)?.[0].play).toBeNull();
    act(() => {
      creation.onOutcomePresented?.(second);
      creation.onPlayComplete?.(second);
    });
    expect(count(0)).toBeVisible();
    expect(newSpeech).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Skip current play" })).not.toBeInTheDocument();
  });
});
