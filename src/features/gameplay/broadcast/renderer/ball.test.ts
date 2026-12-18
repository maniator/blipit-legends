import { Line, Mesh, Scene } from "three";
import { describe, expect, it, vi } from "vitest";

import { createBall } from "./ball";

describe("baseball geometry", () => {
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
