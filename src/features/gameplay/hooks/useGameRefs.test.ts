import * as React from "react";

import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useGameRefs } from "./useGameRefs";

describe("useGameRefs", () => {
  it("publishes the new batter's eligibility in the first commit, before an Instant tick", () => {
    // mgrfull5, top 7. After the pinch hitter strikes out, the walk prompt
    // must precede the next pitch even if the scheduler runs before effects.
    const commits: boolean[] = [];
    const { rerender } = renderHook(
      ({ pending, strikes }) => {
        const { skipDecision } = useGameRefs({
          balls: 0,
          strikes,
          pendingDecision: pending
            ? { kind: "pinch_hitter", candidates: [], teamIdx: 0, lineupIdx: 3 }
            : null,
        });
        React.useLayoutEffect(() => {
          commits.push(skipDecision);
        });
      },
      { initialProps: { pending: true, strikes: 0 } },
    );
    rerender({ pending: false, strikes: 0 });
    rerender({ pending: false, strikes: 2 });
    rerender({ pending: false, strikes: 0 });
    expect(commits).toEqual([false, true, true, false]);
  });

  it("returns skipDecision false initially", () => {
    const { result } = renderHook(() =>
      useGameRefs({
        strikes: 0,
        balls: 0,
        pendingDecision: null,
      }),
    );
    expect(result.current.skipDecision).toBe(false);
  });

  it("sets skipDecision when pendingDecision transitions null→non-null→null", () => {
    const pending = { kind: "bunt" as const };
    const { result, rerender } = renderHook(
      ({ pd }) =>
        useGameRefs({
          strikes: 0,
          balls: 0,
          pendingDecision: pd,
        }),
      { initialProps: { pd: null as typeof pending | null } },
    );
    expect(result.current.skipDecision).toBe(false);
    rerender({ pd: pending });
    rerender({ pd: null });
    expect(result.current.skipDecision).toBe(true);
  });

  it("skipDecision persists across pitches (not reset after one pitch)", () => {
    const pending = { kind: "bunt" as const };
    const { result, rerender } = renderHook(
      ({ pd, strikes, balls }) =>
        useGameRefs({
          strikes,
          balls,
          pendingDecision: pd,
        }),
      { initialProps: { pd: null as typeof pending | null, strikes: 1, balls: 0 } },
    );
    rerender({ pd: pending, strikes: 1, balls: 0 });
    rerender({ pd: null, strikes: 1, balls: 0 });
    expect(result.current.skipDecision).toBe(true);
    rerender({ pd: null, strikes: 2, balls: 0 });
    expect(result.current.skipDecision).toBe(true);
  });

  it("skipDecision resets to false when new batter detected (count back to 0-0)", () => {
    const pending = { kind: "bunt" as const };
    const { result, rerender } = renderHook(
      ({ pd, strikes, balls }) =>
        useGameRefs({
          strikes,
          balls,
          pendingDecision: pd,
        }),
      { initialProps: { pd: null as typeof pending | null, strikes: 1, balls: 0 } },
    );
    rerender({ pd: pending, strikes: 1, balls: 0 });
    rerender({ pd: null, strikes: 1, balls: 0 });
    expect(result.current.skipDecision).toBe(true);
    rerender({ pd: null, strikes: 0, balls: 0 });
    expect(result.current.skipDecision).toBe(false);
  });
});
