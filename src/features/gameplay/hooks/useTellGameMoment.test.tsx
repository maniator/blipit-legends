import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { getGameMoment } from "@shared/utils/gameMoment";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import { useTellGameMoment } from "./useTellGameMoment";

type Game = Parameters<typeof useTellGameMoment>[0];

const open = (game: Game, state: Partial<ContextValue> = {}) => {
  let current = makeContextValue(state);
  const { rerender, unmount } = renderHook((phase: Game) => useTellGameMoment(phase), {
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

describe("useTellGameMoment", () => {
  it("tells of a break between half-innings until the next pitch, and of decisions", () => {
    const { show, unmount } = open("playing", { pitchKey: 3 });
    expect(getGameMoment()).toBe("play");
    show({ pitchKey: 9, atBat: 1 });
    expect(getGameMoment()).toBe("break");
    show({ pitchKey: 10, atBat: 1 });
    expect(getGameMoment()).toBe("play");
    show({ pitchKey: 10, atBat: 1, pendingDecision: { kind: "bunt" } });
    expect(getGameMoment()).toBe("decision");
    show({ pitchKey: 11, atBat: 1, gameOver: true });
    expect(getGameMoment()).toBe("over");
    unmount();
    expect(getGameMoment()).toBeNull();
  });

  it("doesn't take a game opened or loaded mid-inning for a break", () => {
    const { show, unmount } = open("opening");
    expect(getGameMoment()).toBe("opening");
    show({ pitchKey: 80, inning: 5, atBat: 1, gameInstanceId: "game_1" });
    expect(getGameMoment()).toBe("play");
    show({ pitchKey: 30, inning: 2, atBat: 0, gameInstanceId: "game_2" });
    expect(getGameMoment()).toBe("play");
    show({}, "none");
    expect(getGameMoment()).toBe("none");
    unmount();
  });
});
