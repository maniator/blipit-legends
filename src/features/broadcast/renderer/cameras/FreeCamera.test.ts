import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";

import { distanceToWall, offsetPoint, WALL_LENGTH } from "../ballpark/layout";
import { FreeCamera, poseOf } from "./FreeCamera";
import { keepCameraInPark } from "./parkBounds";

describe("keepCameraInPark", () => {
  it("holds a camera inside the walls from anywhere, at any height", () => {
    for (let a = 0; a < Math.PI * 2; a += 0.11)
      for (const r of [0, 12, 18.4, 30, 90, 150, 400])
        for (const height of [-20, 0, 2, 9, 200]) {
          const [x, y, z] = keepCameraInPark([Math.sin(a) * r, height, Math.cos(a) * r]);
          expect(y).toBeGreaterThan(0.5);
          expect(y).toBeLessThan(40);
          expect(distanceToWall(x, z)).toBeGreaterThan(0.75);
        }
  });

  it("slides along the edge without jumping", () => {
    let previous: number[] | null = null;
    for (let u = 0; u < WALL_LENGTH; u += 0.5) {
      const [x, z] = offsetPoint(u, 1.5);
      const at = keepCameraInPark([x, 6, z]);
      if (previous)
        expect(Math.hypot(at[0] - previous[0], at[2] - previous[2]), `at ${u}`).toBeLessThan(2);
      previous = at;
    }
  });

  it("steps around people but may fly over them", () => {
    const person = [3, -20] as const;
    const beside = keepCameraInPark([3.1, 1.6, -20], [person]);
    expect(Math.hypot(beside[0] - 3, beside[2] + 20)).toBeGreaterThan(1.1);
    expect(keepCameraInPark([3.1, 6, -20], [person])).toEqual([3.1, 6, -20]);
  });

  it("leaves a camera alone where it is allowed to be", () => {
    expect(keepCameraInPark([4, 5, -30])).toEqual([4, 5, -30]);
  });
});

describe("FreeCamera", () => {
  const setup = () => {
    const canvas = document.createElement("canvas");
    canvas.setPointerCapture = () => {};
    canvas.releasePointerCapture = () => {};
    const camera = new PerspectiveCamera(30, 0.5, 0.3, 900);
    const free = new FreeCamera(camera, canvas);
    const home = camera.position.clone();
    const stray = () => {
      camera.position.set(80, 90, 300);
      free.update([]);
    };
    return { canvas, camera, free, home, stray };
  };
  const tap = (canvas: HTMLCanvasElement) => {
    for (const type of ["pointerdown", "pointerup"])
      canvas.dispatchEvent(
        Object.assign(new MouseEvent(type, { clientX: 50, clientY: 50, bubbles: true }), {
          isPrimary: true,
          pointerId: 1,
          pointerType: "touch",
        }),
      );
  };

  it("comes back inside after being dragged out", () => {
    const { camera, stray, free } = setup();
    stray();
    expect(distanceToWall(camera.position.x, camera.position.z)).toBeGreaterThan(0.7);
    free.dispose();
  });

  it("returns behind the plate on a double tap or the R key, not on a single tap", () => {
    const { canvas, camera, home, stray, free } = setup();
    stray();
    tap(canvas);
    expect(camera.position.distanceTo(home)).toBeGreaterThan(5);
    tap(canvas);
    expect(camera.position.distanceTo(home)).toBeLessThan(0.01);
    stray();
    canvas.dispatchEvent(new KeyboardEvent("keydown", { key: "r" }));
    expect(camera.position.distanceTo(home)).toBeLessThan(0.01);
    free.dispose();
  });

  describe("started from a broadcast shot", () => {
    /** Far behind the outfield fence, on a very long lens, as the pitching camera stands. */
    const longShot = () => {
      const { canvas, camera, free: usual } = setup();
      usual.dispose();
      camera.position.set(4, 14, -165);
      camera.fov = 1.2;
      camera.lookAt(0, 1.2, -9);
      camera.updateProjectionMatrix();
      const metres = camera.position.distanceTo(new Vector3(0, 1.2, -9));
      const free = new FreeCamera(camera, canvas, poseOf(camera, metres));
      return { canvas, camera, free };
    };
    const press = (canvas: HTMLCanvasElement) =>
      canvas.dispatchEvent(
        Object.assign(new MouseEvent("pointerdown", { clientX: 50, clientY: 50 }), {
          isPrimary: true,
          pointerId: 1,
          pointerType: "touch",
        }),
      );
    const subjectSize = (camera: PerspectiveCamera) =>
      1 /
      (camera.position.distanceTo(new Vector3(0, 1.2, -9)) *
        Math.tan((camera.fov * Math.PI) / 360));

    it("keeps that picture until the viewer takes hold", () => {
      const { camera, free } = longShot();
      free.update([]);
      expect(camera.position.distanceTo(new Vector3(4, 14, -165))).toBeLessThan(1e-6);
      expect(camera.fov).toBe(1.2);
      free.dispose();
    });

    it("then stands in the park on an ordinary lens, with the subject the same size", () => {
      const { canvas, camera, free } = longShot();
      const size = subjectSize(camera);
      press(canvas);
      free.update([]);
      expect(distanceToWall(camera.position.x, camera.position.z)).toBeGreaterThan(0.7);
      expect(camera.fov).toBeGreaterThan(15);
      expect(subjectSize(camera) / size).toBeGreaterThan(0.95);
      expect(subjectSize(camera) / size).toBeLessThan(1.05);
      free.reset();
      free.update([]);
      expect(camera.fov).toBe(1.2);
      free.dispose();
    });
  });
});
