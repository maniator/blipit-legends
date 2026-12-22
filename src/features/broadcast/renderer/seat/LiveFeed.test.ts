import { LiveFeed } from "@blipit/scene3d/renderer/seat/LiveFeed";
import { DEFAULT_SEAT, eyeAt, SCREEN, seatFor } from "@blipit/scene3d/renderer/seat/seats";
import type { Ballpark, QualityLevel } from "@blipit/scene3d/renderer/types";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { WebGLRenderer } from "three";
import { PerspectiveCamera, Scene } from "three";
import { describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

const script = buildPlayScript(playGame(1).events[0]!, { stage: null, pacing: "realistic" });

const setUp = (quality: QualityLevel, looking: readonly [number, number, number]) => {
  const order: string[] = [];
  const renderer = {
    shadowMap: { autoUpdate: true },
    setRenderTarget: vi.fn(),
    render: vi.fn(() => order.push("render")),
  };
  const park = {
    film: vi.fn(() => {
      order.push("light stands");
      return () => void order.push("own stands");
    }),
    update: vi.fn(),
    wantsLivePicture: vi.fn(() => true),
    setLivePicture: vi.fn(),
  };
  const viewer = new PerspectiveCamera(30, 16 / 9, 0.3, 900);
  viewer.position.set(...eyeAt(seatFor(DEFAULT_SEAT)));
  viewer.lookAt(...looking);
  viewer.updateMatrixWorld();
  const pose = vi.fn<(camera: PerspectiveCamera) => void>(() => void order.push("pose"));
  const feed = new LiveFeed({
    renderer: renderer as unknown as WebGLRenderer,
    scene: new Scene(),
    park: park as unknown as Ballpark,
    quality,
  });
  const update = (dt = 1) =>
    feed.update({ frame: { script, time: 1 }, viewer, clock: 0, dt, pose });
  return { feed, order, park, pose, renderer, update, viewer };
};

describe("the live picture on the big screen", () => {
  it("shows the players its own camera sees, not only those the viewer sees", () => {
    const { order, park, pose, update, viewer } = setUp("high", SCREEN.centre);
    update();
    expect(order).toEqual(["pose", "light stands", "render", "own stands"]);
    // Working out the viewer's crowd again for this camera is what made phones stumble.
    expect(park.update).not.toHaveBeenCalled();
    expect(pose.mock.calls[0]![0]).not.toBe(viewer);
    expect(park.setLivePicture).toHaveBeenCalledOnce();
  });

  it("films nothing while nobody looks at the screen, nor on low quality", () => {
    const away = setUp("high", [0, 1, 40]);
    away.update();
    expect(away.renderer.render).not.toHaveBeenCalled();
    const low = setUp("low", SCREEN.centre);
    low.update();
    expect(low.renderer.render).not.toHaveBeenCalled();
  });

  it("films nothing while the screen has something else to show", () => {
    const { park, renderer, update } = setUp("high", SCREEN.centre);
    park.wantsLivePicture.mockReturnValue(false);
    update();
    expect(renderer.render).not.toHaveBeenCalled();
    // Or the last one would flash up before the next is filmed.
    expect(park.setLivePicture).toHaveBeenLastCalledWith(null);
    park.wantsLivePicture.mockReturnValue(true);
    update();
    expect(renderer.render).toHaveBeenCalledOnce();
  });

  it("leaves a struggling device more time for the viewer's own picture", () => {
    const pictures = (dt: number): number => {
      const { renderer, update } = setUp("medium", SCREEN.centre);
      for (let t = 0; t < 10; t += dt) update(dt);
      return renderer.render.mock.calls.length;
    };
    expect(pictures(1 / 60)).toBeGreaterThan(50);
    expect(pictures(1 / 20)).toBeLessThan(35);
  });

  it("draws fewer pictures where each one makes the viewer's own stumble", () => {
    const { renderer, update } = setUp("medium", SCREEN.centre);
    let last = 0;
    const picturesIn = (seconds: number, stumbles: boolean): number => {
      const before = renderer.render.mock.calls.length;
      for (let t = 0; t < seconds; ) {
        const drew = renderer.render.mock.calls.length > last;
        last = renderer.render.mock.calls.length;
        const dt = drew && stumbles ? 1 / 25 : 1 / 60;
        update(dt);
        t += dt;
      }
      return renderer.render.mock.calls.length - before;
    };
    expect(picturesIn(10, false)).toBeGreaterThan(50);
    picturesIn(3, true);
    expect(picturesIn(10, true)).toBeLessThan(35);
    // A phone that has cooled down gets its smoother screen back.
    picturesIn(3, false);
    expect(picturesIn(10, false)).toBeGreaterThan(50);
  });

  it("does not mind one missed refresh on a fast display", () => {
    const { renderer, update } = setUp("medium", SCREEN.centre);
    for (let t = 0, last = 0; t < 10; ) {
      const drew = renderer.render.mock.calls.length > last;
      last = renderer.render.mock.calls.length;
      const dt = drew ? 2 / 120 : 1 / 120;
      update(dt);
      t += dt;
    }
    expect(renderer.render.mock.calls.length).toBeGreaterThan(50);
  });

  it("keeps to its rate and gives the screen back at the end", () => {
    const { feed, park, renderer, update } = setUp("medium", SCREEN.centre);
    const run = (frames: number): void => {
      for (let i = 0; i < frames; i++) update(1 / 60);
    };
    run(9);
    expect(renderer.render).toHaveBeenCalledOnce();
    run(3);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    feed.dispose();
    expect(park.setLivePicture).toHaveBeenLastCalledWith(null);
  });
});
