import { PerspectiveCamera } from "three";
import { describe, expect, it } from "vitest";

import { Swing } from "./Swing";

const FRAME = 1 / 60;

const cameraAt = (yaw: number, x = 0, fov = 20): PerspectiveCamera => {
  const camera = new PerspectiveCamera(fov, 16 / 9, 0.3, 900);
  camera.position.set(x, 9, 15);
  camera.rotation.y = yaw;
  camera.updateMatrixWorld();
  return camera;
};

const after = (from: PerspectiveCamera, to: PerspectiveCamera, dt = FRAME): number => {
  const swing = new Swing();
  swing.follow(from, FRAME);
  swing.follow(to, dt);
  return swing.amount.value;
};

describe("Swing", () => {
  it("streaks the park while a camera pans, by the time the shutter is open", () => {
    expect(after(cameraAt(0), cameraAt(0.01))).toBeCloseTo(1 / 3);
    // On a slow device the camera covers more ground per picture; the streak stays as long.
    expect(after(cameraAt(0), cameraAt(0.02), 2 * FRAME)).toBeCloseTo(1 / 6);
  });

  it("never streaks across a cut", () => {
    expect(after(cameraAt(0), cameraAt(0.5))).toBe(0);
    expect(after(cameraAt(0), cameraAt(0, 20))).toBe(0);
    expect(after(cameraAt(0, 0, 20), cameraAt(0, 0, 6))).toBe(0);
  });

  it("leaves a camera at rest and a paused picture alone", () => {
    expect(after(cameraAt(0.3), cameraAt(0.3))).toBe(0);
    expect(after(cameraAt(0), cameraAt(0.01), 0)).toBe(0);
  });

  it("leaves no streak when the window changes shape or a picture comes late", () => {
    const wider = cameraAt(0.01);
    wider.aspect = 2;
    wider.updateProjectionMatrix();
    expect(after(cameraAt(0), wider)).toBe(0);
    // The clock reports at most a tenth of a second, however long it really took.
    expect(after(cameraAt(0), cameraAt(0.05), 0.1)).toBe(0);
  });

  it("starts without a streak", () => {
    const swing = new Swing();
    swing.follow(cameraAt(1), FRAME);
    expect(swing.amount.value).toBe(0);
  });
});
