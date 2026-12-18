import * as React from "react";

import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import { deriveBroadcastPlay } from "@feat/gameplay/broadcast/model/play";
import { createBroadcastSnapshot } from "@feat/gameplay/broadcast/model/snapshot";
import {
  SPEED_BROADCAST_NORMAL,
  SPEED_BROADCAST_SLOW,
} from "@feat/gameplay/components/GameControls/constants";
import {
  GameProviderWrapper,
  useGameContext,
  useSimulationEvent,
} from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import * as announce from "@feat/gameplay/utils/announce";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useGameAudio } from "./useGameAudio";
import { useGameCommentary } from "./useGameCommentary";

const wrapper = ({ children }: { children: React.ReactNode }) => (
  <React.StrictMode>
    <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
  </React.StrictMode>
);
const speak = vi.mocked(window.speechSynthesis.speak);
const setup = (immediate = false) => {
  const pacing = new BroadcastPacer();
  pacing.setReady(true);
  let key = "";
  const settings = {
    speed: SPEED_BROADCAST_NORMAL,
    paused: false,
    volume: 1,
    gameStarted: true,
    awayTeamDoc: null,
    homeTeamDoc: null,
    presentationPacing: pacing as BroadcastPacer | undefined,
  };
  const hook = renderHook(
    (props) => {
      const context = useGameContext();
      const event = useSimulationEvent();
      React.useLayoutEffect(() => {
        if (!event) return;
        const projected = createBroadcastSnapshot(event.after, [], event);
        key = deriveBroadcastPlay(projected.event!.before, projected)!.eventKey;
        pacing.begin(key, 0, () => {});
        if (immediate) pacing.reveal(key);
      }, [event]);
      useGameAudio(
        context.inning,
        context.atBat,
        context.gameOver,
        context.dispatchLog,
        props.presentationPacing,
      );
      useGameCommentary(props);
      return context;
    },
    { initialProps: settings, wrapper },
  );
  return {
    ...hook,
    pacing,
    settings,
    key: () => key,
    strike: () => act(() => hook.result.current.dispatch({ type: "strike" })),
  };
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.removeItem("commentaryStyle");
});

it.each([SPEED_BROADCAST_NORMAL, SPEED_BROADCAST_SLOW])(
  "waits for an actual frame during a graphics stall at %i",
  (speed) => {
    const view = setup();
    view.rerender({ ...view.settings, speed });
    view.strike();
    vi.advanceTimersByTime(20000);
    expect(speak).not.toHaveBeenCalled();
    expect(announce.isSpeechPending()).toBe(false);
    view.pacing.reveal(view.key());
    expect(speak).toHaveBeenCalledOnce();
    view.pacing.complete(view.key());
    expect(speak).toHaveBeenCalledOnce();
  },
);

it("catches an immediate reveal before the speech effect", () => {
  const view = setup(true);
  view.strike();
  expect(speak).toHaveBeenCalledOnce();
});

it.each(["tv", "radio"])("keeps a held %s call through pause and resume until reveal", (style) => {
  localStorage.setItem("commentaryStyle", JSON.stringify(style));
  const view = setup();
  view.strike();
  view.rerender({ ...view.settings, paused: true });
  vi.advanceTimersByTime(20000);
  view.rerender(view.settings);
  expect(speak).not.toHaveBeenCalled();
  view.pacing.reveal(view.key());
  expect(speak).toHaveBeenCalledOnce();
  view.rerender({ ...view.settings, paused: true });
  view.rerender(view.settings);
  view.pacing.complete(view.key());
  expect(speak).toHaveBeenCalledOnce();
});

it.each(["skip", "mute", "hide", "restore", "reveal"] as const)(
  "does not resurrect a held call after %s while paused",
  (operation) => {
    const view = setup();
    view.strike();
    const key = view.key();
    view.rerender({ ...view.settings, paused: true });
    if (operation === "skip") view.pacing.skip(key);
    if (operation === "mute") view.rerender({ ...view.settings, paused: true, volume: 0 });
    if (operation === "hide") {
      const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
    }
    if (operation === "restore")
      act(() =>
        view.result.current.dispatch({
          type: "restore_game",
          payload: createFreshGameState(["A", "B"]),
        }),
      );
    if (operation === "reveal") view.pacing.reveal(key);
    view.rerender(view.settings);
    view.pacing.complete(key);
    vi.runAllTimers();
    expect(speak).not.toHaveBeenCalled();
  },
);

it.each(["pause", "skip", "mode change", "mute", "restore", "unmount", "speed"] as const)(
  "stays silent when an unresolved play finishes after %s",
  (operation) => {
    const view = setup();
    view.strike();
    if (operation === "pause") view.rerender({ ...view.settings, paused: true });
    if (operation === "skip") view.pacing.skip(view.key());
    if (operation === "mode change")
      view.rerender({ ...view.settings, presentationPacing: undefined });
    if (operation === "mute") view.rerender({ ...view.settings, volume: 0 });
    if (operation === "restore")
      act(() =>
        view.result.current.dispatch({
          type: "restore_game",
          payload: createFreshGameState(["A", "B"]),
        }),
      );
    if (operation === "unmount") view.unmount();
    if (operation === "speed") view.rerender({ ...view.settings, speed: SPEED_BROADCAST_SLOW });
    view.pacing.complete(view.key());
    vi.runAllTimers();
    expect(speak).not.toHaveBeenCalled();
  },
);

it.each([7, 9])(
  "holds special music in inning %i with the voice and preserves log order",
  (inning) => {
    const music = vi
      .spyOn(announce, inning === 7 ? "play7thInningStretch" : "playVictoryFanfare")
      .mockImplementation(() => {});
    const view = setup();
    const game = createFreshGameState(["A", "B"]);
    act(() =>
      view.result.current.dispatch({
        type: "restore_game",
        payload: {
          ...game,
          inning,
          atBat: 0,
          score: [0, 1],
          inningRuns: [[], [1]],
          outs: 2,
          strikes: 2,
        },
      }),
    );
    view.strike();
    const log = [...view.result.current.log];
    if (inning === 7) expect(log.join(" ")).toMatch(/seventh inning stretch/i);
    expect(music).not.toHaveBeenCalled();
    view.pacing.complete(view.key());
    expect(music).toHaveBeenCalledOnce();
    expect(speak).toHaveBeenCalledOnce();
    expect(view.result.current.log).toEqual(log);
  },
);

it("matches the renderer’s team fallback on a manual pitch from a legacy save", () => {
  const view = setup();
  const game = createFreshGameState(["A", "B"]);
  act(() =>
    view.result.current.dispatch({
      type: "restore_game",
      payload: { ...game, gameInstanceId: undefined },
    }),
  );
  view.rerender({ ...view.settings, paused: true });
  view.strike();
  expect(view.key()).toBe("A:B:1");
  expect(speak).not.toHaveBeenCalled();
  view.pacing.reveal(view.key());
  expect(speak).toHaveBeenCalledOnce();
});

it("never announces a restored final as a live win", () => {
  const music = vi.spyOn(announce, "playVictoryFanfare").mockImplementation(() => {});
  const view = setup();
  const game = createFreshGameState(["A", "B"]);
  act(() =>
    view.result.current.dispatch({ type: "restore_game", payload: { ...game, gameOver: true } }),
  );
  expect(music).not.toHaveBeenCalled();
  expect(speak).not.toHaveBeenCalled();
});
