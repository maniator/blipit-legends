import type { PlayScript } from "@feat/broadcast/timeline/types";
import { PerspectiveCamera } from "three";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PortraitCamera } from "./PortraitCamera";

const script = (playerId = "b1"): PlayScript =>
  ({
    revealAt: 5,
    actors: [{ role: "batter", playerId, visible: [0, 9], path: [{ t: 0, at: [0, 0], yaw: 0 }] }],
  }) as unknown as PlayScript;

const cameraAt = (x: number, z: number, fov = 12): PerspectiveCamera => {
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.1, 500);
  camera.position.set(x, 1.7, z);
  camera.lookAt(0, 1.4, 0);
  camera.updateMatrixWorld();
  return camera;
};

const canvas = Object.assign(document.createElement("canvas"), { width: 1280, height: 720 });
const drawImage = vi.fn();

describe("PortraitCamera", () => {
  beforeEach(() => {
    drawImage.mockClear();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as unknown as ReturnType<HTMLCanvasElement["getContext"]>);
  });

  it("takes one picture of each batter, framed inside the shot", () => {
    const deliver = vi.fn();
    const portraits = new PortraitCamera(canvas, deliver);
    const close = cameraAt(1, 8);
    portraits.watch({ script: script(), time: 1, replaying: false }, close);
    portraits.watch({ script: script(), time: 2, replaying: false }, close);
    portraits.watch({ script: script("b2"), time: 2, replaying: false }, close);
    expect(deliver.mock.calls.map(([id]) => id)).toEqual(["b1", "b2"]);
    const [, x, y, wide, tall] = drawImage.mock.calls[0]!;
    expect(Math.min(x, y)).toBeGreaterThanOrEqual(0);
    expect(x + wide).toBeLessThanOrEqual(1280);
    expect(y + tall).toBeLessThanOrEqual(720);
  });

  it("waits for a better look: from behind, too far off, in a replay or after the result", () => {
    const deliver = vi.fn();
    const portraits = new PortraitCamera(canvas, deliver);
    portraits.watch({ script: script(), time: 1, replaying: false }, cameraAt(0, -8));
    portraits.watch({ script: script(), time: 1, replaying: false }, cameraAt(0, 60));
    portraits.watch({ script: script(), time: 1, replaying: true }, cameraAt(1, 8));
    portraits.watch({ script: script(), time: 6, replaying: false }, cameraAt(1, 8));
    expect(deliver).not.toHaveBeenCalled();
  });
});
