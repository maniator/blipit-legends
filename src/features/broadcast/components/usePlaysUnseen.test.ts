import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { SIGN_OFF_MS, usePlaysUnseen } from "./usePlaysUnseen";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const start = (asRadio = true) =>
  renderHook(({ silent }) => usePlaysUnseen(asRadio, silent), { initialProps: { silent: false } });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

it("lets radio finish its final call, breaths included, before it stops", () => {
  const { result, rerender } = start();
  rerender({ silent: true });
  wait(SIGN_OFF_MS - 1);
  expect(result.current).toBe(true);
  rerender({ silent: false });
  wait(SIGN_OFF_MS);
  expect(result.current).toBe(true);
  rerender({ silent: true });
  wait(SIGN_OFF_MS);
  expect(result.current).toBe(false);
});

it("starts again with the next game", () => {
  const { result, rerender } = start();
  rerender({ silent: true });
  wait(SIGN_OFF_MS);
  rerender({ silent: false });
  expect(result.current).toBe(true);
});

it("never carries on for TV", () => {
  expect(start(false).result.current).toBe(false);
});
