import * as React from "react";

import type { DecisionType } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useGameRefs } from "./useGameRefs";

describe("useGameRefs", () => {
  it("publishes the new batter's eligibility in the first commit, before an Instant tick", () => {
    // mgrfull5, top 7. After the pinch hitter strikes out, the walk prompt
    // must precede the next pitch even if the scheduler runs before effects.
    const commits: boolean[] = [];
    const game = createFreshGameState(["Away", "Home"]);
    game.batterIndex = [3, 0];
    game.pendingDecision = { kind: "pinch_hitter", candidates: [], teamIdx: 0, lineupIdx: 3 };
    const { rerender } = renderHook(
      (state) => {
        const { skipDecision } = useGameRefs(state);
        React.useLayoutEffect(() => {
          commits.push(skipDecision);
        });
      },
      { initialProps: game },
    );
    const answered = { ...game, pendingDecision: null };
    rerender(answered);
    rerender({ ...answered, strikes: 2 });
    rerender({ ...answered, batterIndex: [4, 0] });
    expect(commits).toEqual([false, true, true, false]);
  });

  it("holds the answer while the same lineup slot is batting, even after a steal or substitution", () => {
    const game = createFreshGameState(["Away", "Home"]);
    const { result, rerender } = renderHook(useGameRefs, { initialProps: game });
    expect(result.current.skipDecision).toBe(false);
    const pendingDecision: DecisionType = { kind: "bunt" };
    rerender({ ...game, pendingDecision });
    expect(result.current.skipDecision).toBe(false);
    rerender(game);
    expect(result.current.skipDecision).toBe(true);
    rerender({ ...game, batterIndex: [0, 0] });
    expect(result.current.skipDecision).toBe(true);
    rerender({ ...game, batterIndex: [1, 0] });
    expect(result.current.skipDecision).toBe(false);
  });
});
