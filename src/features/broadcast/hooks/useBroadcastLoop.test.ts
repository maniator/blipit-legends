import type { Director } from "@feat/broadcast/director/Director";
import type { SceneStatus } from "@feat/broadcast/hooks/useBroadcastScene";
import { useBroadcastLoop } from "@feat/broadcast/hooks/useBroadcastScene";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

/** Stands in for the timer that runs in a worker, which browsers do not slow down. */
class Ticker {
  static running: Ticker[] = [];
  onmessage: (() => void) | null = null;
  terminate = vi.fn();
  constructor() {
    Ticker.running.push(this);
  }
}

let now = 0;
let frames: FrameRequestCallback[] = [];
const advance = vi.fn();
const director = { advance, frame: () => null, snapshot: () => ({ paused: false }) };
const scene = { measure: vi.fn(), render: vi.fn(), prepare: () => false };
const status = { phase: "ready", scene, canvas: {} };

const drawFrame = () => frames.splice(0).forEach((frame) => frame(now));
const setHidden = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
};
const start = ({ playsUnseen = false, floating = false }) =>
  renderHook(() =>
    useBroadcastLoop({
      director: director as unknown as Director,
      status: status as unknown as SceneStatus,
      camera: "auto",
      playsUnseen,
      floating,
    }),
  );

beforeEach(() => {
  now = 0;
  frames = [];
  Ticker.running = [];
  vi.clearAllMocks();
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal("Worker", Ticker);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, "hidden");
});

it("does not make up on return for the time away", () => {
  const { unmount } = start({});
  setHidden(true);
  now += 60_000;
  setHidden(false);
  now += 16;
  drawFrame();
  expect(advance).toHaveBeenLastCalledWith(0.016);
  unmount();
});

it("keeps radio going while hidden, without drawing", () => {
  const { unmount } = start({ playsUnseen: true });
  setHidden(true);
  now += 40;
  Ticker.running[0].onmessage!();
  expect(advance).toHaveBeenLastCalledWith(0.04);
  expect(scene.render).not.toHaveBeenCalled();
  unmount();
  expect(Ticker.running[0].terminate).toHaveBeenCalled();
});

it("keeps the radio screen going while hidden, and makes up for nothing on return", () => {
  const { unmount } = renderHook(() =>
    useBroadcastLoop({
      director: director as unknown as Director,
      status: { phase: "sound" },
      camera: "auto",
      playsUnseen: true,
    }),
  );
  setHidden(true);
  now += 40;
  Ticker.running[0].onmessage!();
  expect(advance).toHaveBeenLastCalledWith(0.04);
  now += 60_000;
  setHidden(false);
  now += 40;
  Ticker.running[0].onmessage!();
  expect(advance).toHaveBeenLastCalledWith(0.04);
  unmount();
  expect(Ticker.running[0].terminate).toHaveBeenCalled();
});

it("keeps drawing for the floating window while hidden", () => {
  const { unmount } = start({ floating: true });
  setHidden(true);
  now += 40;
  Ticker.running[0].onmessage!();
  expect(scene.render).toHaveBeenCalledTimes(1);
  unmount();
});
