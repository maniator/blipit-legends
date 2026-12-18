import { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import type { BroadcastSnapshot } from "@feat/gameplay/broadcast/model";
import { createStadium } from "@feat/gameplay/broadcast/stadium";
import { Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeGraphics } from "./graphics";
import { createBroadcastRenderer } from "./index";

vi.mock("@feat/gameplay/broadcast/characters", () => ({ loadCharacterFactory: vi.fn() }));
vi.mock("@feat/gameplay/broadcast/stadium", () => ({ createStadium: vi.fn() }));
vi.mock("./graphics", () => ({ makeGraphics: vi.fn() }));

const factory = { createCharacter: vi.fn(), dispose: vi.fn() };
const stadium = {
  group: new Group(),
  setQuality: vi.fn(),
  setScoreboard: vi.fn(),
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

let host: HTMLDivElement;
let controller: AbortController;
let graphics: ReturnType<typeof makeMockGraphics>;
let rafCallback: FrameRequestCallback | undefined;

const mount = (onError = vi.fn()) =>
  createBroadcastRenderer({
    host,
    quality: "automatic",
    camera: "wide",
    reducedMotion: false,
    signal: controller.signal,
    onError,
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

describe("renderer lifecycle", () => {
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
    renderer.dispose();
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
