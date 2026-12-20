import * as THREE from "three";
import { expect, it, vi } from "vitest";

import { createField } from "./field";
import { lerpPoint, outfieldArc, point } from "./geometry";
import { createMaterials, disposeMaterials } from "./materials";

async function field() {
  const load = vi
    .spyOn(THREE.TextureLoader.prototype, "loadAsync")
    .mockImplementation(async () => new THREE.Texture(document.createElement("img")));
  const group = new THREE.Group();
  const materials = await createMaterials("high").finally(() => load.mockRestore());
  const owned = new Set<THREE.Material>(Object.values(materials));
  createField(group, materials);
  group.updateMatrixWorld();
  function dispose() {
    for (const mesh of group.children) {
      if (!(mesh instanceof THREE.Mesh)) continue;
      mesh.geometry.dispose();
      owned.add(mesh.material);
    }
    disposeMaterials(owned);
  }
  return { group, materials, dispose };
}

it("joins infield grass and clay at one height without overlapping the two surfaces", async () => {
  const { group, materials, dispose } = await field();
  try {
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
    dispose();
  }
});

it("keeps the 4.6 m warning track flush with the turf without drawing grass under it", async () => {
  const { group, materials, dispose } = await field();
  try {
    const surfaces = group.children.filter(
      (mesh) =>
        mesh instanceof THREE.Mesh &&
        (mesh.material === materials.turf || mesh.material === materials.track),
    );
    expect(surfaces).toHaveLength(2);
    const outer = outfieldArc();
    const inner = outer.map(({ x, z }) => {
      const scale = 1 - 4.6 / Math.hypot(x, z);
      return point(x * scale, z * scale);
    });
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    for (let i = 1; i < outer.length; i++) {
      // Check each straight fence panel just inside and outside both edges.
      const wall = lerpPoint(outer[i - 1], outer[i], 0.41);
      const lawn = lerpPoint(inner[i - 1], inner[i], 0.41);
      for (const t of [-0.002, 0.002, 0.5, 0.998, 1.002]) {
        const { x, z } = lerpPoint(wall, lawn, t);
        ray.set(new THREE.Vector3(x, 5, z), down);
        const hits = ray.intersectObjects(surfaces, false);
        expect(hits).toHaveLength(1);
        expect(hits[0].point.y).toBeCloseTo(0, 6);
        expect((hits[0].object as THREE.Mesh).material).toBe(
          t > 0 && t < 1 ? materials.track : materials.turf,
        );
      }
    }
  } finally {
    dispose();
  }
});
