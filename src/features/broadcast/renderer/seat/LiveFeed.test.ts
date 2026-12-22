import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { WebGLRenderer } from "three";
import { PerspectiveCamera, Scene } from "three";
import { describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { Ballpark, QualityLevel } from "../types";
import { LiveFeed } from "./LiveFeed";
import { DEFAULT_SEAT, eyeAt, SCREEN, seatFor } from "./seats";

const script = buildPlayScript(playGame(1).events[0]!, { stage: null, pacing: "realistic" });

const setUp = (quality: QualityLevel, looking: readonly [number, number, number]) => {
  const order: string[] = [];
  const renderer = {
    shadowMap: { autoUpdate: true },
    setRenderTarget: vi.fn(),
    render: vi.fn(() => order.push("render")),
  };
  const park = {
    update: vi.fn(() => order.push("crowd")),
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
    expect(order).toEqual(["pose", "crowd", "render"]);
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

  it("keeps to its rate and gives the screen back at the end", () => {
    const { feed, park, renderer, update } = setUp("medium", SCREEN.centre);
    update();
    update(0.05);
    expect(renderer.render).toHaveBeenCalledOnce();
    update(0.2);
    expect(renderer.render).toHaveBeenCalledTimes(2);
    feed.dispose();
    expect(park.setLivePicture).toHaveBeenLastCalledWith(null);
  });
});
