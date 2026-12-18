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
  let bench: ReturnType<typeof createArchitecture>;
  beforeEach(async () => {
    vi.spyOn(THREE.TextureLoader.prototype, "loadAsync").mockResolvedValue(new THREE.Texture());
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    group = new THREE.Group();
    bench = createArchitecture(group, await createMaterials("low"));
    group.updateMatrixWorld(true);
  });
  afterEach(() => {
    bench.dispose();
    vi.restoreAllMocks();
  });

  it("uses both club colors and reusable poses for the staff and freezes for reduced motion", () => {
    const mesh = batch(group, "Dugout uniforms");
    const shader = {
      vertexShader: THREE.ShaderLib.standard.vertexShader,
      uniforms: {},
    } as Parameters<THREE.Material["onBeforeCompile"]>[0];
    (mesh.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
    const frame = {
      time: 1500,
      anticipation: 0.8,
      reaction: 0,
      colors: ["#b52b5c", "#5c7628"],
      reducedMotion: false,
    } as const;
    const poses = shader.uniforms.fanBones.value as THREE.DataTexture;
    const initial = (poses.image.data as Float32Array).slice();
    bench.update(frame);
    expect(shader.uniforms.fanHome.value.getHexString()).toBe("5c7628");
    expect(shader.uniforms.fanAway.value.getHexString()).toBe("b52b5c");
    expect(poses.image.data).not.toEqual(initial);
    bench.update({ ...frame, reducedMotion: true });
    const frozen = poses.version;
    bench.update({ ...frame, time: 7200, reaction: -1, reducedMotion: true });
    expect(poses.version).toBe(frozen);
  });

  it("keeps all four player entrances open and screens the bend inside the dugout", () => {
    const wall = batch(group, "Dugout structure");
    for (const side of [-1, 1]) {
      const look = new THREE.Vector3(-side, 0, 1).normalize();
      const visible = (along: number, outside: number) => {
        const eye = new THREE.Vector3(
          side * (along + outside) * Math.SQRT1_2,
          1.52,
          (along - outside) * Math.SQRT1_2,
        );
        return new THREE.Raycaster(eye, look, 0, 4).intersectObject(wall).length === 0;
      };
      for (const gate of [12, 26.8]) {
        expect(visible(gate, 8.65)).toBe(true);
        expect(visible(gate + (gate === 12 ? 1.86 : -1.86), 9.68)).toBe(false);
      }
    }
  });

  it("keeps benches accessible from the field and gives each team a sheltered crew", () => {
    const benches = locations(batch(group, "Dugout benches"));
    const members = group.children.filter(
      (mesh): mesh is THREE.InstancedMesh =>
        mesh instanceof THREE.InstancedMesh && mesh.name === "Dugout uniforms",
    );
    expect(new Set(members.map((m) => m.geometry)).size).toBeGreaterThanOrEqual(4);
    expect(new Set(members.map((m) => m.material)).size).toBe(1);
    const reserves = members.flatMap(locations);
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
