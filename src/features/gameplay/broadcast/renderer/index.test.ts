import { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import {
  broadcastElapsedAtProgress,
  broadcastOutcomeProgress,
  type BroadcastPlay,
  broadcastPlayDuration,
  type BroadcastSnapshot,
  sampleBroadcastPlay,
} from "@feat/gameplay/broadcast/model";
import { setFloatingWindow } from "@feat/gameplay/broadcast/pip/visibility";
import { createStadium } from "@feat/gameplay/broadcast/stadium";
import { Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ActorPool } from "./actorPool";
import { makeGraphics } from "./graphics";
import { createBroadcastRenderer } from "./index";
import { Replay } from "./replay";

vi.mock("@feat/gameplay/broadcast/characters", () => ({ loadCharacterFactory: vi.fn() }));
vi.mock("@feat/gameplay/broadcast/stadium", () => ({ createStadium: vi.fn() }));
vi.mock("./graphics", () => ({ makeGraphics: vi.fn() }));

const factory = { createCharacter: vi.fn(), dispose: vi.fn() };
const stadium = {
  group: new Group(),
  setQuality: vi.fn(),
  setScoreboard: vi.fn(),
  setCrowdFrame: vi.fn(),
  setTimeOfDay: vi.fn(),
  setView: vi.fn(),
  dispose: vi.fn(),
};

const makeMockGraphics = () => {
  const canvas = document.createElement("canvas");
  return {
    canvas,
    renderer: { render: vi.fn() },
    preset: "high" as const,
    frameBudget: 1000 / 60,
    resize: vi.fn(() => ({ width: 640, height: 400 })),
    setQuality: vi.fn(() => "high" as const),
    observe: vi.fn(() => true),
    dispose: vi.fn(() => canvas.remove()),
  };
};
const snapshot: BroadcastSnapshot = {
  teams: ["a", "b"],
  teamLabels: ["Away", "Home"],
  pitchKey: 1,
  inning: 1,
  atBat: 0,
  outs: 0,
  strikes: 0,
  balls: 0,
  score: [0, 0],
  gameOver: false,
  defensiveShift: false,
  players: [],
};

const after: BroadcastSnapshot = { ...snapshot, pitchKey: 2, score: [1, 0], gameOver: true };
const homeRun: BroadcastPlay = {
  eventKey: "hr",
  kind: "home-run",
  before: snapshot,
  after,
  swung: true,
  contact: "deep",
  halfChanged: false,
  walkOff: true,
  intentionalWalk: false,
};

let host: HTMLDivElement;
let controller: AbortController;
let graphics: ReturnType<typeof makeMockGraphics>;
let rafCallback: FrameRequestCallback | undefined;

const mount = (
  onError = vi.fn(),
  onPlayComplete = vi.fn(),
  onOutcomePresented = vi.fn(),
  replay?: Replay,
  onCue = vi.fn(),
) =>
  createBroadcastRenderer({
    host,
    quality: "automatic",
    camera: "wide",
    reducedMotion: false,
    signal: controller.signal,
    onError,
    onPlayComplete,
    onOutcomePresented,
    replay,
    onCue,
  });

beforeEach(() => {
  vi.clearAllMocks();
  host = document.createElement("div");
  document.body.append(host);
  graphics = makeMockGraphics();
  controller = new AbortController();
  vi.mocked(makeGraphics).mockReturnValue(graphics as unknown as ReturnType<typeof makeGraphics>);
  vi.mocked(loadCharacterFactory).mockResolvedValue(factory);
  vi.mocked(createStadium).mockResolvedValue(stadium);
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((cb: FrameRequestCallback) => {
      rafCallback = cb;
      return 1;
    }),
  );
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  controller.abort();
  host.remove();
  rafCallback = undefined;
  vi.unstubAllGlobals();
});

function expectAssetCancellation() {
  const signal = vi.mocked(loadCharacterFactory).mock.calls[0][0];
  expect(signal).toBeDefined();
  expect(vi.mocked(createStadium).mock.calls[0][2]).toBe(signal);
  expect(signal?.aborted).toBe(true);
}

describe("renderer lifecycle", () => {
  it("passes only drawn frames with their presented scores to a single floating output", async () => {
    const renderer = await mount();
    const frame = vi.fn();
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    renderer.setFrameOutput(frame);
    rafCallback?.(1000);
    expect(frame).toHaveBeenCalledExactlyOnceWith(graphics.canvas, snapshot);
    expect(graphics.renderer.render.mock.invocationCallOrder[0]).toBeLessThan(
      frame.mock.invocationCallOrder[0],
    );
    rafCallback?.(1000 + broadcastPlayDuration(6500, homeRun));
    expect(frame).toHaveBeenLastCalledWith(graphics.canvas, after);
    renderer.setFrameOutput(undefined);
    rafCallback?.(30000);
    expect(frame).toHaveBeenCalledTimes(2);
    renderer.dispose();
  });

  it("wakes a settled picture when entering PiP without restarting a play", async () => {
    const complete = vi.fn();
    const renderer = await mount(vi.fn(), complete);
    renderer.update({ snapshot, play: null, speed: 6500, paused: true });
    rafCallback?.(1000);
    const frame = vi.fn();
    vi.mocked(requestAnimationFrame).mockClear();
    renderer.setFrameOutput(frame);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    rafCallback?.(2000);
    expect(requestAnimationFrame).toHaveBeenCalledTimes(1);
    expect(frame).toHaveBeenCalledExactlyOnceWith(graphics.canvas, snapshot);
    expect(complete).not.toHaveBeenCalled();
    renderer.dispose();
  });

  it.each([60, 72, 75, 90, 120, 144])("keeps a steady 60 draws per second at %i Hz", async (hz) => {
    const renderer = await mount();
    renderer.update({ snapshot, play: null, speed: 6500, paused: false });
    for (let i = 0; i <= hz * 3; i++) rafCallback?.(1000 + (1000 * i) / hz);
    expect(graphics.renderer.render).toHaveBeenCalledTimes(181);
    renderer.dispose();
  });

  it("resizes before drawing the settling frame and ignores discontinuous samples", async () => {
    let visible = false;
    graphics.observe.mockImplementation(() => {
      visible = false;
      return true;
    });
    graphics.renderer.render.mockImplementation(() => {
      visible = true;
    });
    const complete = vi.fn(() => expect(visible).toBe(true));
    const renderer = await mount(vi.fn(), complete);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    rafCallback?.(1000);
    expect(graphics.observe).not.toHaveBeenCalled();
    rafCallback?.(1000 + broadcastPlayDuration(6500, homeRun));
    expect(graphics.observe).toHaveBeenCalledTimes(1);
    expect(visible).toBe(true);
    expect(complete).toHaveBeenCalledWith("hr");
    renderer.setReducedMotion(true);
    rafCallback?.(30000);
    expect(graphics.observe).toHaveBeenCalledTimes(1);
    renderer.dispose();
  });

  it("suppresses a forced final-frame reaction without muting a naturally completed play", async () => {
    const cue = vi.fn();
    const renderer = await mount(vi.fn(), vi.fn(), vi.fn(), undefined, cue);
    const run = { snapshot: after, play: homeRun, speed: 6500, paused: false };
    renderer.update(run);
    rafCallback?.(1000);
    renderer.skipPlay();
    rafCallback?.(1100);
    expect(cue).not.toHaveBeenCalled();
    renderer.update({ ...run, play: { ...homeRun, eventKey: "second" } });
    rafCallback?.(1200);
    rafCallback?.(1200 + broadcastPlayDuration(6500, homeRun));
    expect(cue).toHaveBeenCalledExactlyOnceWith("groan", expect.anything());
    expect(graphics.renderer.render.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      cue.mock.invocationCallOrder[0],
    );
    renderer.dispose();
  });

  it("starts the home walk-off roar once after rendering the settled frame", async () => {
    const cue = vi.fn();
    const renderer = await mount(vi.fn(), vi.fn(), vi.fn(), undefined, cue);
    const play: BroadcastPlay = {
      ...homeRun,
      before: { ...snapshot, inning: 9, atBat: 1 },
      after: { ...after, inning: 9, atBat: 1, score: [0, 1] },
    };
    renderer.update({ snapshot: play.after, play, speed: 6500, paused: false });
    rafCallback?.(1000);
    expect(cue).not.toHaveBeenCalledWith("cheer", expect.anything());
    const end = 1000 + broadcastPlayDuration(6500, play);
    rafCallback?.(end);
    expect(cue).toHaveBeenCalledExactlyOnceWith("cheer", { celebration: "walk-off" });
    expect(graphics.renderer.render.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      cue.mock.invocationCallOrder[0],
    );
    rafCallback?.(end + 150);
    expect(cue).toHaveBeenCalledOnce();
    renderer.dispose();
  });

  it("never plays a crowd reaction for a failed outcome frame", async () => {
    const onError = vi.fn();
    const cue = vi.fn();
    const renderer = await mount(onError, vi.fn(), vi.fn(), undefined, cue);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    rafCallback?.(1000);
    graphics.renderer.render.mockImplementationOnce(() => {
      throw new Error("GPU render error");
    });
    rafCallback?.(1000 + broadcastPlayDuration(6500, homeRun));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(cue).not.toHaveBeenCalled();
  });

  it("synchronizes the in-park board on replay without cueing or completing live events", async () => {
    const callback = vi.fn();
    const replay = new Replay();
    const renderer = await mount(callback, callback, callback, replay, callback);
    renderer.update({ snapshot: after, play: null, speed: 0, paused: false });
    rafCallback?.(1000);
    replay.remember(homeRun);
    replay.start(homeRun);
    rafCallback?.(1040);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 0, inning: "TOP 1" }),
    );
    renderer.setReducedMotion(true);
    expect(replay.animating).toBe(false);
    replay.seek(1);
    rafCallback?.(1100);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 1, inning: "FINAL" }),
    );
    replay.seek(0);
    rafCallback?.(1150);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 0 }),
    );
    replay.stop();
    rafCallback?.(1200);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 1, inning: "FINAL" }),
    );
    expect(callback).not.toHaveBeenCalled();
    renderer.dispose();
  });

  it("mounts once, renders snapshots, and releases scene and canvas on dispose", async () => {
    const renderer = await mount();
    expect(host.firstChild).toBe(graphics.canvas);
    renderer.update({ snapshot, play: null, speed: 700, paused: false });
    expect(stadium.setScoreboard).toHaveBeenCalledWith({
      away: "Away",
      home: "Home",
      awayScore: 0,
      homeScore: 0,
      inning: "TOP 1",
    });
    rafCallback?.(1000);
    expect(graphics.renderer.render).toHaveBeenCalledTimes(1);
    expect(stadium.setView).toHaveBeenCalledTimes(1);
    renderer.setTimeOfDay("sunset");
    expect(stadium.setTimeOfDay).toHaveBeenCalledWith("sunset");
    renderer.setCamera("free");
    expect(graphics.canvas.tabIndex).toBe(0);
    renderer.setReducedMotion(true);
    renderer.setQuality("low");
    renderer.dispose();
    renderer.dispose();
    expect(host.firstChild).toBeNull();
    expect(factory.dispose).toHaveBeenCalledTimes(1);
    expect(stadium.dispose).toHaveBeenCalledTimes(1);
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
    expect(cancelAnimationFrame).toHaveBeenCalled();
  });

  it("settles paused scenes until the next update or camera interaction", async () => {
    const renderer = await mount();
    renderer.update({ snapshot, play: null, speed: 700, paused: true });
    const requests = vi.mocked(requestAnimationFrame);
    const initialRequests = requests.mock.calls.length;
    rafCallback?.(1000);
    expect(requests).toHaveBeenCalledTimes(initialRequests);
    renderer.update({ snapshot, play: null, speed: 700, paused: true });
    expect(requests).toHaveBeenCalledTimes(initialRequests + 1);
    rafCallback?.(1034);
    renderer.setCamera("free");
    expect(requests).toHaveBeenCalledTimes(initialRequests + 2);
    rafCallback?.(1068);
    expect(requests).toHaveBeenCalledTimes(initialRequests + 3);
    rafCallback?.(1102);
    expect(requests).toHaveBeenCalledTimes(initialRequests + 3);
    graphics.canvas.dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true }),
    );
    expect(requests).toHaveBeenCalledTimes(initialRequests + 4);
    renderer.dispose();
  });

  it("publishes the same score to the stadium and floating picture at clearance, before FINAL", async () => {
    const onOutcome = vi.fn();
    const picture = vi.fn();
    const renderer = await mount(vi.fn(), vi.fn(), onOutcome);
    renderer.setFrameOutput(picture);
    const draw = vi.spyOn(ActorPool.prototype, "update");
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    const wall = broadcastElapsedAtProgress(6500, homeRun, broadcastOutcomeProgress(homeRun));
    // The renderer advances its first frame by 34 ms. Use that as the
    // first timestamp and leave a full floating frame between samples.
    rafCallback?.(34);
    rafCallback?.(wall - 90);
    expect(picture.mock.lastCall?.[1]).toBe(snapshot);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 0 }),
    );
    rafCallback?.(wall + 52);
    const crossing = sampleBroadcastPlay(homeRun, broadcastOutcomeProgress(homeRun)).ball;
    expect(draw.mock.lastCall?.[0].ball).toEqual(crossing);
    const visible = picture.mock.lastCall?.[1];
    expect(visible).toMatchObject({
      score: [1, 0],
      gameOver: false,
      liveResult: { label: "Home run" },
    });
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 1, inning: "TOP 1" }),
    );
    const updates = stadium.setScoreboard.mock.calls.length;
    rafCallback?.(wall + 152);
    expect(draw.mock.lastCall?.[0].ball).not.toEqual(crossing);
    draw.mockRestore();
    expect(picture.mock.lastCall?.[1]).toBe(visible);
    expect(stadium.setScoreboard).toHaveBeenCalledTimes(updates);
    expect(onOutcome).not.toHaveBeenCalled();
    rafCallback?.(broadcastPlayDuration(6500, homeRun));
    expect(picture.mock.lastCall?.[1]).toBe(after);
    expect(onOutcome).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    renderer.dispose();
  });

  it("shows the pre-play scoreboard, then acknowledges the final rendered authoritative frame", async () => {
    const complete = vi.fn();
    const outcome = vi.fn();
    const renderer = await mount(vi.fn(), complete, outcome);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 0, inning: "TOP 1" }),
    );
    rafCallback?.(1000);
    rafCallback?.(3000);
    expect(complete).not.toHaveBeenCalled();
    expect(outcome).not.toHaveBeenCalled();
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 0 }),
    );
    rafCallback?.(1000 + broadcastPlayDuration(6500, homeRun));
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 1, inning: "FINAL" }),
    );
    expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    expect(outcome).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    expect(graphics.renderer.render.mock.invocationCallOrder.at(-1)!).toBeLessThan(
      outcome.mock.invocationCallOrder[0],
    );
    expect(outcome.mock.invocationCallOrder[0]).toBeLessThan(complete.mock.invocationCallOrder[0]);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    rafCallback?.(14000);
    expect(complete).toHaveBeenCalledTimes(1);
    renderer.dispose();
  });

  it("reveals a routine pitch result on the actual contact frame rather than on simulation advance", async () => {
    const complete = vi.fn();
    const outcome = vi.fn();
    const renderer = await mount(vi.fn(), complete, outcome);
    const next = { ...snapshot, pitchKey: 2, strikes: 1 };
    const strike: BroadcastPlay = {
      ...homeRun,
      kind: "called-strike",
      eventKey: "strike",
      after: next,
      walkOff: false,
      swung: false,
    };
    renderer.update({ snapshot: next, play: strike, speed: 6500, paused: false });
    expect(outcome).not.toHaveBeenCalled();
    rafCallback?.(1000);
    rafCallback?.(2490);
    expect(outcome).not.toHaveBeenCalled();
    rafCallback?.(2524);
    expect(outcome).toHaveBeenCalledExactlyOnceWith("strike");
    expect(complete).not.toHaveBeenCalled();
    rafCallback?.(5000);
    expect(complete).toHaveBeenCalledExactlyOnceWith("strike");
    expect(outcome).toHaveBeenCalledTimes(1);
    renderer.dispose();
  });

  it("acknowledges only the latest play when skipping or switching to Instant", async () => {
    const outcome = vi.fn();
    const complete = vi.fn();
    const renderer = await mount(vi.fn(), complete, outcome);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    rafCallback?.(1000);
    const replaced = { ...homeRun, eventKey: "latest" };
    renderer.update({ snapshot: after, play: replaced, speed: 0, paused: false });
    expect(outcome).not.toHaveBeenCalled();
    expect(complete).not.toHaveBeenCalled();
    rafCallback?.(1034);
    expect(outcome).toHaveBeenCalledExactlyOnceWith("latest");
    expect(complete).toHaveBeenCalledExactlyOnceWith("latest");
    renderer.dispose();
  });

  it("coalesces Instant updates without treating deliberate gaps as GPU stalls", async () => {
    const complete = vi.fn();
    const replay = new Replay();
    const renderer = await mount(vi.fn(), complete, vi.fn(), replay);
    const requests = vi.mocked(requestAnimationFrame);
    const run = { snapshot, play: null, speed: 0, paused: false };
    renderer.update(run);
    rafCallback?.(performance.now());
    const initialRequests = requests.mock.calls.length;
    for (let i = 2; i < 100; i++) {
      replay.remember({ ...homeRun, eventKey: String(i) });
      renderer.update({ ...run, snapshot: { ...snapshot, pitchKey: i } });
    }
    expect(requests).toHaveBeenCalledTimes(initialRequests);
    expect(graphics.observe).not.toHaveBeenCalled();
    renderer.update({ ...run, paused: true });
    expect(requests).toHaveBeenCalledTimes(initialRequests + 1);
    rafCallback?.(performance.now() + 100);
    renderer.update({ ...run, snapshot: after, play: homeRun });
    expect(requests).toHaveBeenCalledTimes(initialRequests + 2);
    rafCallback?.(performance.now() + 200);
    expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    expect(graphics.renderer.render).toHaveBeenCalledTimes(3);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ inning: "FINAL", awayScore: 1 }),
    );
    renderer.dispose();
  });

  it("never charges a new delivery for time spent drawing the previous scene", async () => {
    const outcome = vi.fn();
    const renderer = await mount(vi.fn(), vi.fn(), outcome);
    const run = { snapshot, speed: 6500, paused: false };
    renderer.update({ ...run, play: null });
    rafCallback?.(1000);
    const play = { ...homeRun, kind: "ball" as const, after: snapshot, walkOff: false };
    renderer.update({ ...run, play });
    rafCallback?.(5000);
    expect(outcome).not.toHaveBeenCalled();
    rafCallback?.(6550);
    expect(outcome).toHaveBeenCalledExactlyOnceWith(play.eventKey);
    renderer.dispose();
  });

  it("skips an individual play to the rendered after-state, even when frozen by Pause", async () => {
    const complete = vi.fn();
    const renderer = await mount(vi.fn(), complete);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    rafCallback?.(1000);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: true });
    rafCallback?.(1034);
    expect(complete).not.toHaveBeenCalled();
    renderer.skipPlay();
    expect(complete).not.toHaveBeenCalled();
    rafCallback?.(1068);
    expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    expect(stadium.setScoreboard).toHaveBeenLastCalledWith(
      expect.objectContaining({ awayScore: 1, inning: "FINAL" }),
    );
    renderer.dispose();
  });

  it("matches the hidden video timer and restores the opener without remounting", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      const renderer = await mount();
      renderer.setFrameOutput(vi.fn());
      renderer.update({ snapshot, play: null, speed: 6500, paused: false });
      setFloatingWindow("video");
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(graphics.resize).toHaveBeenLastCalledWith(true);
      vi.advanceTimersByTime(160);
      expect(graphics.observe).toHaveBeenLastCalledWith(50, 50);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(graphics.resize).toHaveBeenLastCalledWith(false);
      rafCallback?.(1000);
      rafCallback?.(1034);
      expect(graphics.observe).toHaveBeenLastCalledWith(34, 1000 / 30);
      expect(makeGraphics).toHaveBeenCalledOnce();
      renderer.dispose();
    } finally {
      setFloatingWindow(null);
      hidden.mockRestore();
      vi.useRealTimers();
    }
  });

  it("keeps the live play and score gated while video PiP has the only visible field", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      const complete = vi.fn();
      const renderer = await mount(vi.fn(), complete);
      const output = vi.fn();
      renderer.setFrameOutput(output);
      renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
      rafCallback?.(1000);
      setFloatingWindow("video");
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(complete).not.toHaveBeenCalled();
      expect(output.mock.calls.at(-1)?.[1]).toEqual(homeRun.before);
      setFloatingWindow(null);
      expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
      renderer.dispose();
    } finally {
      setFloatingWindow(null);
      hidden.mockRestore();
    }
  });

  it("does not strand the scheduler when the tab becomes hidden", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      const complete = vi.fn();
      const renderer = await mount(vi.fn(), complete);
      renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
      rafCallback?.(1000);
      hidden.mockReturnValue(true);
      document.dispatchEvent(new Event("visibilitychange"));
      expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      rafCallback?.(1034);
      expect(complete).toHaveBeenCalledTimes(1);
      renderer.dispose();
    } finally {
      hidden.mockRestore();
    }
  });

  it("settles with reduced motion and never completes an event abandoned by disposal", async () => {
    const complete = vi.fn();
    const renderer = await mount(vi.fn(), complete);
    renderer.update({ snapshot: after, play: homeRun, speed: 6500, paused: false });
    renderer.setReducedMotion(true);
    expect(complete).not.toHaveBeenCalled();
    rafCallback?.(1000);
    expect(complete).toHaveBeenCalledExactlyOnceWith(homeRun.eventKey);
    renderer.setReducedMotion(false);
    renderer.update({
      snapshot: after,
      play: { ...homeRun, eventKey: "next" },
      speed: 6500,
      paused: false,
    });
    renderer.dispose();
    rafCallback?.(13000);
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it("fails safely if a rendering context is lost", async () => {
    const onError = vi.fn();
    const renderer = await mount(onError);
    graphics.canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(host.firstChild).toBeNull();
    renderer.dispose();
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
  });

  it("releases already available assets when another asset fails", async () => {
    vi.mocked(createStadium).mockRejectedValueOnce(new Error("invalid texture"));
    await expect(mount()).rejects.toThrow("invalid texture");
    expectAssetCancellation();
    expect(factory.dispose).toHaveBeenCalledTimes(1);
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
    expect(host.firstChild).toBeNull();
  });

  it("releases assets finishing after a canceled mode change", async () => {
    let finish!: (value: typeof factory) => void;
    vi.mocked(loadCharacterFactory).mockReturnValueOnce(
      new Promise<typeof factory>((resolve) => {
        finish = resolve;
      }),
    );
    const pending = mount();
    controller.abort();
    finish(factory);
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
    expect(factory.dispose).toHaveBeenCalledTimes(1);
    expect(stadium.dispose).toHaveBeenCalledTimes(1);
    expect(host.firstChild).toBeNull();
  });

  it("fails a stalled asset initialization on deadline and disposes assets arriving after it", async () => {
    vi.useFakeTimers();
    try {
      let finish!: (value: typeof factory) => void;
      vi.mocked(loadCharacterFactory).mockReturnValueOnce(
        new Promise<typeof factory>((resolve) => {
          finish = resolve;
        }),
      );
      const pending = mount();
      const rejected = expect(pending).rejects.toThrow("Timed out loading the local 3D");
      await vi.advanceTimersByTimeAsync(25_001);
      expectAssetCancellation();
      await rejected;
      expect(graphics.dispose).toHaveBeenCalledTimes(1);
      expect(stadium.dispose).toHaveBeenCalledTimes(1);
      expect(host.firstChild).toBeNull();
      expect(factory.dispose).not.toHaveBeenCalled();
      finish(factory);
      await Promise.resolve();
      expect(factory.dispose).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels promptly even if the asset loader never resolves", async () => {
    vi.mocked(loadCharacterFactory).mockReturnValueOnce(new Promise(() => {}));
    const pending = mount();
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await rejected;
    expectAssetCancellation();
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
    expect(host.firstChild).toBeNull();
  });

  it("rejects a lost graphics context during initialization without duplicate error callbacks", async () => {
    vi.mocked(loadCharacterFactory).mockReturnValueOnce(new Promise(() => {}));
    const onError = vi.fn();
    const pending = mount(onError);
    const rejected = expect(pending).rejects.toThrow("graphics context was lost");
    graphics.canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    await rejected;
    expectAssetCancellation();
    expect(onError).not.toHaveBeenCalled();
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
  });

  it("falls back when rendering itself fails", async () => {
    const onError = vi.fn();
    const renderer = await mount(onError);
    graphics.renderer.render.mockImplementationOnce(() => {
      throw new Error("GPU render error");
    });
    renderer.update({ snapshot, play: null, speed: 700, paused: false });
    rafCallback?.(1000);
    expect(onError).toHaveBeenCalledTimes(1);
    expect(host.firstChild).toBeNull();
    expect(graphics.dispose).toHaveBeenCalledTimes(1);
  });
});
