import * as THREE from "three";
import { expect, it, vi } from "vitest";

import { createField } from "./field";
import { createMaterials, disposeMaterials } from "./materials";

it("joins infield grass and clay at one height without overlapping the two surfaces", async () => {
  const load = vi
    .spyOn(THREE.TextureLoader.prototype, "loadAsync")
    .mockImplementation(async () => new THREE.Texture(document.createElement("img")));
  const group = new THREE.Group();
  const materials = await createMaterials("high");
  const owned = new Set<THREE.Material>(Object.values(materials));
  try {
    createField(group, materials);
    group.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    function surface(x: number, z: number) {
      ray.set(new THREE.Vector3(x, 5, z), down);
      const hits = ray
        .intersectObjects(group.children, false)
        .filter(
          ({ object }) =>
            object instanceof THREE.Mesh && object.geometry instanceof THREE.ShapeGeometry,
        );
      expect(hits).toHaveLength(1);
      return {
        y: hits[0].point.y,
        clay: (hits[0].object as THREE.Mesh).material === materials.clay,
      };
    }

    // Probe both sides of all four edges, away from bases, chalk and the mound.
    for (const side of [-1, 1]) {
      for (const length of [-6.9, 8.1]) {
        const inner = surface(side * 8.35 * 0.99, 19.4 + length * 0.99);
        const outer = surface(side * 8.35 * 1.01, 19.4 + length * 1.01);
        expect(inner.clay).toBe(false);
        expect(outer.clay).toBe(true);
        expect(inner.y).toBeCloseTo(outer.y, 6);
      }
    }
  } finally {
    load.mockRestore();
    for (const mesh of group.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      mesh.geometry.dispose();
      owned.add(mesh.material);
    }
    disposeMaterials(owned);
  }
});
