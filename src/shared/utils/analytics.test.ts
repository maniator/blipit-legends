import { afterEach, beforeEach, expect, it, vi } from "vitest";

type Analytics = typeof import("./analytics");
let analytics: Analytics;
const report = vi.fn();
const hide = (hidden: boolean) => vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  vi.stubGlobal("requestIdleCallback", undefined);
  window.blipitReport = report as unknown as Window["blipitReport"];
  analytics = await import("./analytics");
});
afterEach(() => {
  delete window.blipitReport;
  report.mockReset();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("sends after the current work is done, not during it", () => {
  analytics.sendEvent("one", { count: 1, on: true });
  analytics.sendEvent("two");
  expect(report).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(report.mock.calls).toEqual([
    ["one", { count: 1, on: true }, "/"],
    ["two", {}, "/"],
  ]);
});

it("waits for an idle moment where the browser offers one", () => {
  const idle = vi.fn((run: () => void) => run());
  vi.stubGlobal("requestIdleCallback", idle);
  analytics.sendEvent("one");
  expect(idle).toHaveBeenCalledOnce();
  expect(report).toHaveBeenCalledOnce();
});

it("does nothing where nothing is reported or without a connection", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  analytics.sendEvent("one");
  vi.restoreAllMocks();
  delete window.blipitReport;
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
  expect(report).toHaveBeenCalledWith("one", { view: "classic" }, "/");
});

it("stops an event that repeats without end, and leaves the others alone", () => {
  for (let i = 0; i < 5000; i++) analytics.sendEvent("loop");
  analytics.sendEvent("other");
  vi.runAllTimers();
  expect(report).toHaveBeenCalledTimes(analytics.MOST_PER_NAME + 1);
});

it("says which page is open, also when that page opened offline", () => {
  analytics.sendPageView("/teams/:teamId/edit");
  analytics.sendEvent("one");
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  analytics.sendPageView("/game");
  online.mockReturnValue(true);
  analytics.sendEvent("two");
  vi.runAllTimers();
  expect(report.mock.calls).toEqual([
    ["$pageview", {}, "/teams/:teamId/edit"],
    ["one", {}, "/teams/:teamId/edit"],
    ["two", {}, "/game"],
  ]);
});

it("sends at once when the page is being hidden", () => {
  analytics.sendEvent("before");
  hide(true);
  document.dispatchEvent(new Event("visibilitychange"));
  expect(report).toHaveBeenCalledTimes(1);
  analytics.sendEvent("while hidden");
  expect(report).toHaveBeenCalledTimes(2);
});

it("keeps an analytics error away from the game", () => {
  report.mockImplementation(() => {
    throw new Error("blocked");
  });
  analytics.sendEvent("one");
  expect(() => vi.runAllTimers()).not.toThrow();
});
