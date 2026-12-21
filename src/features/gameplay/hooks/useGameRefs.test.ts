import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { useGameRefs } from "./useGameRefs";

describe("useGameRefs", () => {
  it("returns skipDecision false initially", () => {
    const { result } = renderHook(() =>
      useGameRefs({
        atBatKey: "1-0-0",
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
          atBatKey: "1-0-0",
          pendingDecision: pd,
        }),
      { initialProps: { pd: null as typeof pending | null } },
    );
    expect(result.current.skipDecision).toBe(false);
    rerender({ pd: pending });
    rerender({ pd: null });
    expect(result.current.skipDecision).toBe(true);
  });

  const answerDecision = () => {
    const pending = { kind: "bunt" as const };
    const atBatKey = "1-0-0";
    const hook = renderHook(
      (props: { pendingDecision: typeof pending | null; atBatKey: string }) => useGameRefs(props),
      { initialProps: { pendingDecision: null as typeof pending | null, atBatKey } },
    );
    hook.rerender({ pendingDecision: pending, atBatKey });
    return hook;
  };

  it("skipDecision persists for the rest of the same at-bat", () => {
    const { result, rerender } = answerDecision();
    rerender({ pendingDecision: null, atBatKey: "1-0-0" });
    expect(result.current.skipDecision).toBe(true);
    rerender({ pendingDecision: null, atBatKey: "1-0-0" });
    expect(result.current.skipDecision).toBe(true);
  });

  it("resets for the next batter even when the count never left 0-0", () => {
    const { result, rerender } = answerDecision();
    rerender({ pendingDecision: null, atBatKey: "1-0-0" });
    expect(result.current.skipDecision).toBe(true);
    rerender({ pendingDecision: null, atBatKey: "1-0-1" });
    expect(result.current.skipDecision).toBe(false);
  });

  it("does not skip the next batter when the decision itself ended the at-bat", () => {
    const { result, rerender } = answerDecision();
    rerender({ pendingDecision: null, atBatKey: "1-0-1" });
    expect(result.current.skipDecision).toBe(false);
  });
});
