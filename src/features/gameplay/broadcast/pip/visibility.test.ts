import { afterEach, expect, it, vi } from "vitest";

import {
  broadcastHidden,
  hasExternalBroadcast,
  onBroadcastVisibility,
  requestBroadcastFrame,
  setFloatingWindow,
} from "./visibility";

afterEach(() => {
  setFloatingWindow(null);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("does not turn a hidden tab into a hidden game until native video closes", () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const observed: boolean[] = [];
  const stop = onBroadcastVisibility(() => observed.push(broadcastHidden()));
  expect(broadcastHidden()).toBe(true);
  setFloatingWindow("video");
  setFloatingWindow("video");
  expect(hasExternalBroadcast()).toBe(true);
  setFloatingWindow(null);
  stop();
  document.dispatchEvent(new Event("visibilitychange"));
  expect(observed).toEqual([false, true]);
});

it("schedules one cancellable video frame without waiting for a hidden rAF", () => {
  vi.useFakeTimers();
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const frame = vi.fn();
  setFloatingWindow("video");
  requestBroadcastFrame(frame)();
  requestBroadcastFrame(frame);
  vi.advanceTimersByTime(1000);
  expect(frame).toHaveBeenCalledOnce();
});

it("uses the document window's frame clock and stops following it on return", () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  const child = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: false }),
    requestAnimationFrame: vi.fn(() => 47),
    cancelAnimationFrame: vi.fn(),
  });
  const listener = vi.fn();
  const stop = onBroadcastVisibility(listener);
  setFloatingWindow(child as unknown as Window);
  expect(broadcastHidden()).toBe(false);
  requestBroadcastFrame(vi.fn())();
  expect(child.cancelAnimationFrame).toHaveBeenCalledWith(47);
  child.document.hidden = true;
  child.document.dispatchEvent(new Event("visibilitychange"));
  expect(broadcastHidden()).toBe(true);
  child.dispatchEvent(new Event("pagehide"));
  child.document.hidden = false;
  child.document.dispatchEvent(new Event("visibilitychange"));
  expect(hasExternalBroadcast()).toBe(false);
  expect(listener).toHaveBeenCalledTimes(3);
  stop();
});
