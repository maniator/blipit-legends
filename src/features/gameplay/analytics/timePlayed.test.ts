import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const sendEvent = vi.hoisted(() => vi.fn());
vi.mock("@shared/utils/analytics", () => ({ sendEvent }));

let timePlayed: typeof import("./timePlayed");

const pass = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000));
const show = (hidden: boolean) =>
  act(() => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
    document.dispatchEvent(new Event("visibilitychange"));
  });
const play = (running = true) =>
  renderHook((props) => timePlayed.useTimePlayed(props.running), { initialProps: { running } });

beforeEach(async () => {
  vi.useFakeTimers();
  vi.resetModules();
  sendEvent.mockClear();
  timePlayed = await import("./timePlayed");
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete window.blipitReport;
});

it("reports the time a game ran in front of the player, each time the page is hidden", () => {
  const { rerender } = play();
  pass(10);
  rerender({ running: false });
  pass(100);
  rerender({ running: true });
  pass(5);
  expect(sendEvent).not.toHaveBeenCalled();
  show(true);
  pass(100);
  show(false);
  pass(5);
  show(true);
  expect(sendEvent.mock.calls).toEqual([
    ["session_end", { seconds: 15, final: false }],
    ["session_end", { seconds: 20, final: false }],
  ]);
});

it("reports once more when the page closes, unless nothing was added", () => {
  play();
  pass(3);
  act(() => void window.dispatchEvent(new Event("pagehide")));
  show(true);
  show(false);
  show(true);
  expect(sendEvent.mock.calls).toEqual([["session_end", { seconds: 3, final: true }]]);
});

it("reports the time watched in a window over other apps when that window closes", () => {
  const popOut = (open: boolean) =>
    vi
      .spyOn(document, "pictureInPictureElement", "get")
      .mockReturnValue(open ? document.body : null);
  Object.defineProperty(document, "pictureInPictureElement", { get: () => null, configurable: true }); // prettier-ignore
  play();
  pass(10);
  popOut(true);
  show(true);
  pass(20);
  popOut(false);
  act(() => void document.dispatchEvent(new Event("leavepictureinpicture")));
  pass(50);
  const seconds = sendEvent.mock.calls.filter(([name]) => name === "session_end");
  expect(seconds.map(([, details]) => details.seconds)).toEqual([10, 30]);
});

it("says nothing about a page where no game ran", () => {
  play(false);
  pass(100);
  show(true);
  expect(sendEvent).not.toHaveBeenCalled();
});

it("starts counting again when the visit gets another id", () => {
  const reporter = Object.assign(vi.fn(), { visit: "one" });
  window.blipitReport = reporter as unknown as Window["blipitReport"];
  play();
  pass(10);
  show(true);
  show(false);
  reporter.visit = "two";
  pass(4);
  show(true);
  show(false);
  pass(2);
  show(true);
  const seconds = sendEvent.mock.calls.map(([, details]) => details.seconds);
  expect(seconds).toEqual([10, 4, 6]);
});

it("calls a visit engaged once, after half a minute of play in several pieces", () => {
  const first = play();
  pass(20);
  first.unmount();
  pass(100);
  play();
  pass(9);
  expect(sendEvent).not.toHaveBeenCalled();
  pass(1);
  timePlayed.reportCommand();
  pass(100);
  expect(sendEvent.mock.calls).toEqual([["engaged", { engaged_by: "play" }]]);
});

it("calls a visit engaged at the first order the player gives", () => {
  play();
  pass(2);
  timePlayed.reportCommand();
  timePlayed.reportCommand();
  pass(100);
  expect(sendEvent.mock.calls).toEqual([["engaged", { engaged_by: "command" }]]);
});
