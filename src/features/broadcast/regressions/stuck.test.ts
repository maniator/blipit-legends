import type { Character, CharacterLibrary, TeamLook } from "@blipit/scene3d/renderer/types";
import { useBroadcastLoop } from "@feat/broadcast/hooks/useBroadcastScene";
import { ActorPool, SETTING_UP } from "@feat/broadcast/renderer/scene/ActorPool";
import { renderHook } from "@testing-library/react";
import { Group, PerspectiveCamera } from "three";
import { afterEach, expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, label } from "./games.testHelper";

const look: TeamLook = {
  primary: "#123456",
  secondary: "#ffffff",
  home: true,
  abbreviation: "HOM",
} as TeamLook;

const library = {
  create: (): Character =>
    ({
      object: new Group(),
      setDistance: () => {},
      applyPose: () => {},
      setBat: () => {},
      dispose: () => {},
    }) as unknown as Character,
} as unknown as CharacterLibrary;

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Reported: the game stops for good between innings. The clock waits for a cast to be built. */
it.each([11, 42, 777])(
  "builds the cast of every play of a complete game, seed %s",
  async (seed) => {
    const pool = new ActorPool(new Group(), library, [look, look]);
    const camera = new PerspectiveCamera(30, 1.78, 0.3, 900);
    const stuck: string[] = [];
    let stage = 0;
    for (const script of filmGame(seed)) {
      await takeTurn();
      let frames = 0;
      while (pool.prepare(script) && frames <= script.actors.length) {
        pool.update(script, 0, camera);
        frames++;
      }
      if (frames > script.actors.length) stuck.push(label(script, "cast", 0));
      // Two moments of each play, another two every time; each poses everybody from scratch.
      const at = (stage++ % 5) / 10;
      for (const k of [at, at + 0.5]) pool.update(script, k * script.duration, camera);
    }
    expect(stuck).toEqual([]);
  },
  300_000,
);

/** Whatever else goes wrong while people are being built, the game goes on. */
it("moves on when the cast is never complete", () => {
  vi.useFakeTimers({
    toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setInterval"],
  });
  const script = filmGame(11)[0];
  let time = 0;
  const director = {
    advance: (seconds: number) => (time += seconds),
    frame: () => ({ script, time, replaying: false }),
    snapshot: () => ({ paused: false }),
  };
  const scene = {
    settingUp: SETTING_UP,
    prepare: () => true,
    measure: () => {},
    render: () => {},
  };
  const { unmount } = renderHook(() =>
    useBroadcastLoop({ director, status: { phase: "ready", scene }, camera: "auto" } as never),
  );
  vi.advanceTimersByTime(2000);
  expect(time).toBeLessThan(0.1);
  vi.advanceTimersByTime(8000);
  expect(time).toBeGreaterThan(1);
  unmount();
}, 300_000);

/** Radio has no frames to draw, and phones stop frames as soon as they show something else. */
it("keeps a radio game going without animation frames", () => {
  vi.useFakeTimers({ toFake: ["performance", "setInterval", "clearInterval"] });
  vi.stubGlobal("requestAnimationFrame", () => 0);
  let time = 0;
  const director = { advance: (seconds: number) => (time += seconds) };
  const { unmount } = renderHook(() =>
    useBroadcastLoop({ director, status: { phase: "sound" }, camera: "auto" } as never),
  );
  vi.advanceTimersByTime(3000);
  expect(time).toBeCloseTo(3, 1);
  unmount();
  vi.advanceTimersByTime(3000);
  expect(time).toBeCloseTo(3, 1);
});
