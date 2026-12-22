import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Analytics = typeof import("./analytics");
let analytics: Analytics;
const gtag = vi.fn();
const hide = (hidden: boolean) => vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal("requestIdleCallback", undefined);
  window.gtag = gtag;
  analytics = await import("./analytics");
});
afterEach(() => {
  delete window.gtag;
  gtag.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("sends after the current work is done, not during it", () => {
  analytics.sendEvent("one", { count: 1, on: true });
  analytics.sendEvent("two");
  expect(gtag).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(gtag.mock.calls).toEqual([
    ["event", "one", { count: 1, on: true }],
    ["event", "two", {}],
  ]);
});

it("waits for an idle moment where the browser offers one", () => {
  const idle = vi.fn((run: () => void) => run());
  vi.stubGlobal("requestIdleCallback", idle);
  analytics.sendEvent("one");
  expect(idle).toHaveBeenCalledOnce();
  expect(gtag).toHaveBeenCalledOnce();
});

it("does nothing without Google Analytics or a connection", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  analytics.sendEvent("one");
  vi.restoreAllMocks();
  delete window.gtag;
  analytics.sendEvent("one");
  expect(vi.getTimerCount()).toBe(0);
});

it("never lets names, sentences or broken numbers through", () => {
  analytics.sendEvent("one", {
    player: "Babe Ruth",
    team: "Yankees",
    text: "x".repeat(41),
    wrong: NaN,
    view: "classic",
  });
  vi.runAllTimers();
  expect(gtag).toHaveBeenCalledWith("event", "one", { view: "classic" });
});

it("stops an event that repeats without end, and leaves the others alone", () => {
  for (let i = 0; i < 5000; i++) analytics.sendEvent("loop");
  analytics.sendEvent("other");
  vi.runAllTimers();
  expect(gtag).toHaveBeenCalledTimes(analytics.MOST_PER_NAME + 1);
});

it("sends at once when the page is being hidden", () => {
  analytics.sendEvent("before");
  hide(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(gtag).toHaveBeenCalledTimes(1);
  analytics.sendEvent("while hidden");
  expect(gtag).toHaveBeenCalledTimes(2);
});

it("keeps an analytics error away from the game", () => {
  gtag.mockImplementation(() => {
    throw new Error("blocked");
  });
  analytics.sendEvent("one");
  expect(() => vi.runAllTimers()).not.toThrow();
});
