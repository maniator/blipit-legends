import { type Camera, Frustum, Matrix4, type PerspectiveCamera, Sphere, Vector3 } from "three";

import { SECTIONS } from "./stands";

export interface VisibleSection {
  id: number;
  distance: number;
  /** Screen pixels per metre, on a 1080-line screen, at the section's nearest edge. */
  pixels: number;
}

const LINES = 1080;

/** Pixels per metre at one metre away. */
export const sharpness = (camera: Camera): number =>
  LINES / (2 * Math.tan((((camera as PerspectiveCamera).fov ?? 40) * Math.PI) / 360));

/** Which seating sections a camera can see, nearest first. */
export const createView = () => {
  const frustum = new Frustum();
  const matrix = new Matrix4();
  const eye = new Vector3();
  const spheres = SECTIONS.map((s) => new Sphere(new Vector3(...s.centre), s.radius + 1));
  return {
    sections: (camera: Camera): VisibleSection[] => {
      camera.updateMatrixWorld();
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      );
      eye.setFromMatrixPosition(camera.matrixWorld);
      const zoom = sharpness(camera);
      const seen: VisibleSection[] = [];
      spheres.forEach((sphere, id) => {
        if (!frustum.intersectsSphere(sphere)) return;
        const distance = Math.max(1, eye.distanceTo(sphere.center) - sphere.radius);
        seen.push({ id, distance, pixels: zoom / distance });
      });
      return seen.sort((a, b) => a.distance - b.distance);
    },
  };
};
