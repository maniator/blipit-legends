import { act, renderHook } from "@testing-library/react";
import type * as React from "react";
import { beforeEach, describe, expect, it } from "vitest";

import { useCrowdVolume } from "./useCrowdVolume";

const slideTo = (value: string) => ({ target: { value } }) as React.ChangeEvent<HTMLInputElement>;

describe("useCrowdVolume", () => {
  beforeEach(() => localStorage.clear());

  it("is off until somebody turns it on, and remembers how loud it was", () => {
    const { result } = renderHook(() => useCrowdVolume());
    expect(result.current.volume).toBe(0);
    act(() => result.current.onToggle());
    expect(result.current.volume).toBe(0.6);
    act(() => result.current.onChange(slideTo("0.3")));
    act(() => result.current.onToggle());
    expect(result.current.volume).toBe(0);
    act(() => result.current.onToggle());
    expect(result.current.volume).toBe(0.3);
  });

  it("ignores nonsense, stored or given", () => {
    localStorage.setItem("crowdVolume", '"loud"');
    const { result } = renderHook(() => useCrowdVolume());
    expect(result.current.volume).toBe(0);
    act(() => result.current.onChange(slideTo("")));
    expect(result.current.volume).toBe(0);
  });
});
