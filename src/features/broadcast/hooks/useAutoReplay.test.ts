import * as React from "react";

import { Director, REPLAY_COMES_IN } from "@feat/broadcast/director/Director";
import { replaysFor } from "@feat/broadcast/director/replays";
import { filmGame } from "@feat/broadcast/regressions/games.testHelper";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { act, renderHook } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { useAutoReplay } from "./useAutoReplay";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const options = { pacing: "realistic", enabled: true, deciding: false } as const;

let game: PlayScript[];
let at: number;
beforeAll(() => {
  game = filmGame(42);
  at = game.findIndex((script) => replaysFor(script, options));
});

let stage: HTMLElement;
beforeEach(() => {
  stage = document.body.appendChild(document.createElement("section"));
  return () => stage.remove();
});

/** A big play is over and its replay is on its way, with the next play already waiting. */
const setUp = () => {
  const director = new Director(
    "realistic",
    { onOver: (script) => replaysFor(script, options) },
    game[at].event.seq - 1,
  );
  director.enqueue([game[at].event]);
  while (!director.snapshot().replayComing) director.advance(0.05);
  director.enqueue([game[at + 1].event]);
  const onSkip = vi.fn();
  const hook = renderHook(
    ({ wanted }) => {
      const show = React.useSyncExternalStore(director.subscribe, director.snapshot);
      const ref = React.useRef(stage);
      return useAutoReplay({ director, show, stage: ref, wanted, onSkip });
    },
    { initialProps: { wanted: true } },
  );
  const begin = () => act(() => director.advance(REPLAY_COMES_IN + 0.01));
  const replaying = () => {
    const now = director.snapshot();
    return now.replaying || now.replayComing;
  };
  const nextPlayIsOn = () => {
    act(() => director.advance(0.05));
    return director.frame()?.script.event === game[at + 1].event && !director.snapshot().settled;
  };
  return { ...hook, onSkip, begin, replaying, nextPlayIsOn };
};

describe("an automatic replay", () => {
  it.each(["on its way", "showing"])(
    "makes room at once for a decision or the viewer's own camera (%s)",
    (when) => {
      const { rerender, begin, replaying } = setUp();
      if (when === "showing") begin();
      expect(replaying()).toBe(true);
      rerender({ wanted: false });
      expect(replaying()).toBe(false);
    },
  );

  it.each([
    ["a press on the picture", () => stage.dispatchEvent(new Event("pointerdown"))],
    ["any key", () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "x" }))],
  ])("ends with %s", (_, press) => {
    const { result, begin, replaying, nextPlayIsOn } = setUp();
    begin();
    expect(result.current.autoReplay).toBe(true);
    act(() => void press());
    expect(replaying()).toBe(false);
    expect(nextPlayIsOn()).toBe(true);
  });

  it.each([true, false])("is all that Next play ends (finger or mouse: %s)", (pointer) => {
    const { result, begin, onSkip, nextPlayIsOn } = setUp();
    begin();
    if (pointer) act(() => void stage.dispatchEvent(new Event("pointerdown")));
    act(() => result.current.skip());
    expect(onSkip).not.toHaveBeenCalled();
    expect(nextPlayIsOn()).toBe(true);
    act(() => result.current.skip());
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
