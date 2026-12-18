import {
  BufferGeometry,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";

// A regulation baseball is ~7.3cm in diameter. Slightly increased display radius
// preserves legibility when the director holds a wide shot.
export function createBall() {
  const radius = 0.048;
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
