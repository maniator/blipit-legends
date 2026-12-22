import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { isUpdateNoticeHeld } from "@shared/utils/updateNotice";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import { useHoldUpdateNotice } from "./useHoldUpdateNotice";

type Game = Parameters<typeof useHoldUpdateNotice>[0];

const open = (game: Game, state: Partial<ContextValue> = {}) => {
  let current = makeContextValue(state);
  const { rerender, unmount } = renderHook((phase: Game) => useHoldUpdateNotice(phase), {
    initialProps: game,
    wrapper: ({ children }: React.PropsWithChildren) => (
      <GameContext.Provider value={current}>{children}</GameContext.Provider>
    ),
  });
  return {
    unmount,
    show: (next: Partial<ContextValue>, phase: Game = "playing") => {
      current = makeContextValue(next);
      rerender(phase);
    },
  };
};

describe("useHoldUpdateNotice", () => {
  it("holds the notice until the half-inning ends", () => {
    const { show, unmount } = open("playing", { pitchKey: 3 });
    expect(isUpdateNoticeHeld()).toBe(true);
    show({ pitchKey: 9, atBat: 1 });
    expect(isUpdateNoticeHeld()).toBe(false);
    show({ pitchKey: 10, atBat: 1 });
    expect(isUpdateNoticeHeld()).toBe(true);
    unmount();
    expect(isUpdateNoticeHeld()).toBe(false);
  });

  it("doesn't take a game that continues mid-inning for a break", () => {
    const { show, unmount } = open("opening");
    expect(isUpdateNoticeHeld()).toBe(true);
    show({ pitchKey: 80, inning: 5, atBat: 1 });
    expect(isUpdateNoticeHeld()).toBe(true);
    unmount();
  });

  it("lets the notice through after the final out and when there is no game", () => {
    const { show, unmount } = open("playing", { pitchKey: 3 });
    show({ pitchKey: 4, gameOver: true });
    expect(isUpdateNoticeHeld()).toBe(false);
    unmount();
    const nothing = open("none");
    expect(isUpdateNoticeHeld()).toBe(false);
    nothing.unmount();
  });
});
