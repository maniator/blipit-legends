import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useOutOfSight } from "./useOutOfSight";

describe("noticing that a decision cannot be seen", () => {
  const element = document.createElement("div");
  const child = element.appendChild(document.createElement("button"));
  const dialog = document.createElement("dialog");
  const original = document.elementFromPoint;
  let onTop: Element | null = child;

  beforeEach(() => {
    vi.useFakeTimers();
    onTop = child;
    element.getBoundingClientRect = () => new DOMRect(0, 0, 100, 50);
    document.elementFromPoint = () => onTop;
  });
  afterEach(() => {
    vi.useRealTimers();
    document.elementFromPoint = original;
  });

  const look = () => act(() => vi.advanceTimersByTime(300));

  it("reports a dialog on top and scrolling away, and recovers", () => {
    const { result } = renderHook(() => useOutOfSight({ current: element }, true));
    expect(result.current).toBe(false);
    onTop = dialog;
    look();
    expect(result.current).toBe(true);
    onTop = child;
    look();
    expect(result.current).toBe(false);
    onTop = null;
    look();
    expect(result.current).toBe(true);
  });

  it("does not carry over to the next decision", () => {
    const ref = { current: element };
    const { result, rerender } = renderHook(({ active }) => useOutOfSight(ref, active), {
      initialProps: { active: true },
    });
    onTop = dialog;
    look();
    rerender({ active: false });
    expect(result.current).toBe(false);
  });
});
