import { Line, Mesh, PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from "three";
import { describe, expect, it, vi } from "vitest";

import { createBall } from "./ball";

describe("baseball geometry", () => {
  it("keeps seams and leather together at trackable distance and real scale in close-ups", () => {
    const ball = createBall();
    const scene = new Scene();
    scene.add(ball.group);
    let pixelRatio = 1;
    const renderer = {
      domElement: { height: 360 },
      getPixelRatio: () => pixelRatio,
    } as unknown as WebGLRenderer;
    const camera = new PerspectiveCamera(25, 1.6, 0.1, 800);
    ball.group.position.set(0, 1, 0);
    ball.group.rotation.x = 0.5;
    scene.updateMatrixWorld();
    const draw = (distance: number) => {
      camera.position.set(0, 1, distance);
      camera.updateMatrixWorld();
      const scales = ball.group.children.map((obj) => {
        const mesh = obj as Mesh;
        mesh.onBeforeRender(
          renderer,
          scene,
          camera,
          mesh.geometry,
          Array.isArray(mesh.material) ? mesh.material[0] : mesh.material,
          ball.group,
        );
        return new Vector3().setFromMatrixScale(mesh.matrixWorld).x;
      });
      expect(scales[0]).toBeCloseTo(scales[1]);
      expect(ball.group.scale.toArray()).toEqual([1, 1, 1]);
      return scales[0];
    };
    try {
      expect(draw(4)).toBe(1);
      const distant = draw(64);
      expect(distant).toBeGreaterThan(2);
      expect(draw(64)).toBe(distant);
      expect(draw(160)).toBeLessThanOrEqual(4);
      // A ball over the infield should cover four CSS pixels, even
      // after a retina resize. Far wides retain the scale cap.
      for (pixelRatio of [1, 1.5, 2]) {
        renderer.domElement.height = 360 * pixelRatio;
        const diameter = (0.037 * 360 * camera.projectionMatrix.elements[5]) / 30;
        expect(draw(30) * diameter).toBeCloseTo(4);
        expect(draw(160)).toBeLessThanOrEqual(4);
      }
      expect(draw(4)).toBe(1);
    } finally {
      ball.dispose();
    }
  });
  it("owns actual ball surface and stitched seam resources and releases both", () => {
    const ball = createBall();
    const scene = new Scene();
    scene.add(ball.group);
    const surface = ball.group.children[0] as Mesh;
    const seam = ball.group.children[1] as Line;
    expect(surface).toBeInstanceOf(Mesh);
    expect(seam).toBeInstanceOf(Line);
    expect(seam.geometry.getAttribute("position").count).toBe(65);
    const surfaceGeometry = vi.spyOn(surface.geometry, "dispose");
    const seamGeometry = vi.spyOn(seam.geometry, "dispose");
    const surfaceMaterial = vi.spyOn(surface.material as any, "dispose");
    const seamMaterial = vi.spyOn(seam.material as any, "dispose");
    ball.dispose();
    expect(scene.children).toHaveLength(0);
    expect(surfaceGeometry).toHaveBeenCalledTimes(1);
    expect(seamGeometry).toHaveBeenCalledTimes(1);
    expect(surfaceMaterial).toHaveBeenCalledTimes(1);
    expect(seamMaterial).toHaveBeenCalledTimes(1);
  });
});
