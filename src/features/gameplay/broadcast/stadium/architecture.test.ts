import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createArchitecture } from "./architecture";
import { createMaterials } from "./materials";
import { stadiumBowl } from "./stands";

function batch(group: THREE.Group, name: string) {
  const mesh = group.getObjectByName(name);
  expect(mesh, name).toBeInstanceOf(THREE.InstancedMesh);
  return mesh as THREE.InstancedMesh;
}

function matrixAt(mesh: THREE.InstancedMesh, index: number) {
  const matrix = new THREE.Matrix4();
  mesh.getMatrixAt(index, matrix);
  return matrix;
}

function locations(mesh: THREE.InstancedMesh) {
  return Array.from({ length: mesh.count }, (_, i) =>
    new THREE.Vector3().setFromMatrixPosition(matrixAt(mesh, i)),
  );
}

describe("Legends Ballpark architecture", () => {
  let group: THREE.Group;
  beforeEach(async () => {
    vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    group = new THREE.Group();
    const parts = ["Skin", "Uniform", "Hair", "Eyes", "Footwear"].map((name) => ({
      geometry: Object.assign(new THREE.BoxGeometry(0.4, 1.25, 0.4), { name: "Spectator" + name }),
      lowGeometry: new THREE.PlaneGeometry(),
      material: new THREE.MeshStandardMaterial({ name }),
      palette: [0xffffff],
    }));
    createArchitecture(group, await createMaterials("low"), parts);
    group.updateMatrixWorld(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("keeps benches accessible from the field and gives each team a sheltered crew", () => {
    const benches = locations(batch(group, "Dugout benches"));
    const reserves = locations(batch(group, "Dugout uniforms"));
    expect(benches).toHaveLength(2);
    for (const bench of benches) {
      const team = reserves.filter((p) => p.distanceTo(bench) < 7);
      expect(team.length).toBeGreaterThanOrEqual(6);
      for (const p of team) {
        const eye = p.clone().add(new THREE.Vector3(0, 1.2, 0));
        const view = new THREE.Vector3(-Math.sign(p.x), 0, 1).normalize();
        const structure = batch(group, "Dugout structure");
        const sightline = new THREE.Raycaster(eye, view, 0, 4);
        expect(sightline.intersectObject(structure)).toHaveLength(0);
        expect(
          new THREE.Raycaster(eye, new THREE.Vector3(0, 1, 0), 0, 2).intersectObject(structure)
            .length,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("keeps an unobstructed view through the front-row backstop barrier", () => {
    const panes = batch(group, "Backstop glass");
    expect(panes.count).toBeGreaterThanOrEqual(3);
    expect((panes.material as THREE.Material).opacity).toBeLessThan(0.1);
    const view = new THREE.Raycaster(
      new THREE.Vector3(0, 2.425, 0),
      new THREE.Vector3(0, 0, -1),
      0,
      28,
    );
    expect(view.intersectObject(panes).length).toBeGreaterThan(0);
    expect(view.intersectObject(batch(group, "Guardrails"))).toHaveLength(0);
  });

  it("fits four warmup lanes inside the park, clear of the field", () => {
    const mound = locations(batch(group, "Bullpen rubbers"));
    const plate = locations(batch(group, "Bullpen plates"));
    expect(mound).toHaveLength(4);
    expect(plate).toHaveLength(4);
    const bowl = stadiumBowl();
    for (const [i, rubber] of mound.entries()) {
      const target = plate[i];
      expect(Math.hypot(rubber.x - target.x, rubber.z - target.z)).toBeCloseTo(18.44, 3);
      for (const p of [rubber, target]) {
        expect(Math.abs(p.x) - p.z).toBeGreaterThan(2);
        const wall = bowl.findIndex(
          (a, j) => a.x > 0 && a.z < p.z && bowl[(j + 1) % bowl.length].z >= p.z,
        );
        const a = bowl[wall],
          b = bowl[(wall + 1) % bowl.length];
        expect(Math.abs(p.x)).toBeLessThan(a.x + ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) - 1);
      }
    }
    expect(batch(group, "Coach boxes").count).toBeGreaterThanOrEqual(6);
  });

  it("aims the independently dimmable floodlights down at the diamond", () => {
    const lamps = batch(group, "Tower lamps");
    expect(lamps.count).toBe(6 * 24);
    const material = lamps.material as THREE.MeshStandardMaterial;
    expect(material.name).toBe("Floodlights");
    expect(material.emissive.getHex()).toBe(0xfff6dd);
    expect(material.emissiveIntensity).toBe(0.1);
    for (const [i, p] of locations(lamps).entries()) {
      const toward = new THREE.Vector3(0, 0, 25).sub(p).normalize();
      const normal = new THREE.Vector3(0, 0, 1).transformDirection(matrixAt(lamps, i));
      expect(normal.dot(toward)).toBeGreaterThan(0.98);
    }
  });

  it("batches the pads, signage and netting without masking the field with opaque mesh", () => {
    expect(batch(group, "Wall padding").count).toBeGreaterThan(100);
    const signs = batch(group, "Legends signs");
    expect(signs.count).toBeGreaterThan(4);
    const fascia = locations(signs).filter((p) => p.y > 2);
    expect(fascia).toHaveLength(2);
    for (const p of fascia) {
      const outward = new THREE.Vector3(-Math.sign(p.x), 0, 1).normalize();
      const upperEdge = p.clone().add(new THREE.Vector3(0, 0.18, 0));
      const sightline = new THREE.Raycaster(upperEdge.add(outward), outward.negate(), 0, 1);
      expect(sightline.intersectObject(batch(group, "Dugout structure"))).toHaveLength(0);
    }
    const net = group.getObjectByName("Backstop net") as THREE.LineSegments;
    expect(net).toBeInstanceOf(THREE.LineSegments);
    expect((net.material as THREE.Material).depthWrite).toBe(false);
    expect(group.children.length).toBeLessThan(46);
  });
});
