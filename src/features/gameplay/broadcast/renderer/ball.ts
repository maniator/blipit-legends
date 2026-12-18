import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  SphereGeometry,
  Vector3,
} from "three";

// The hands and pocket are fitted to a regulation ball at close range.
export function createBall() {
  const radius = 0.037;
  const geometry = new SphereGeometry(radius, 24, 16);
  const leather = new MeshStandardMaterial({ color: 0xf5eddb, roughness: 0.74 });
  const mesh = new Mesh(geometry, leather);
  mesh.castShadow = true;

  const seamMaterial = new LineBasicMaterial({ color: 0xae342e });
  const seamPoints: Vector3[] = [];
  // Closed figure-eight seam drawn on the actual spherical surface.
  for (let step = 0; step <= 64; step++) {
    const t = (step / 64) * Math.PI * 2;
    const theta = Math.PI / 2 + 0.53 * Math.cos(2 * t);
    seamPoints.push(
      new Vector3(
        radius * 1.002 * Math.sin(theta) * Math.cos(t),
        radius * 1.002 * Math.cos(theta),
        radius * 1.002 * Math.sin(theta) * Math.sin(t),
      ),
    );
  }
  const seam = new BufferGeometry().setFromPoints(seamPoints);
  const group = new Group();
  group.add(mesh, new Line(seam, seamMaterial));
  const view = new Vector3();
  const scale = new Vector3();
  // A regulation ball projects to less than one pixel on some wide shots.
  // Apply the same bounded screen-space correction to leather and stitches
  // for the colour pass only. The group, grip and shadow retain true size.
  for (const part of group.children) {
    part.onBeforeRender = (renderer, _scene, camera) => {
      if (!(camera instanceof PerspectiveCamera)) return;
      view.setFromMatrixPosition(group.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      const pixels =
        (radius * renderer.domElement.height * camera.projectionMatrix.elements[5]) /
        Math.max(0.01, -view.z);
      // Aim for four CSS pixels on a normal or retina display. If
      // adaptive resolution drops, retain two covered samples or more.
      const minimum = Math.max(2.4, 4 * renderer.getPixelRatio());
      const size = Math.min(4, Math.max(1, minimum / pixels));
      part.matrixWorld.copy(group.matrixWorld).scale(scale.setScalar(size));
    };
  }

  return {
    group,
    dispose() {
      group.removeFromParent();
      geometry.dispose();
      leather.dispose();
      seam.dispose();
      seamMaterial.dispose();
    },
  };
}
