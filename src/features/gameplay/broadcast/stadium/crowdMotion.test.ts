import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { createCrowd, type SpectatorPart } from "./spectators";

const position = (geometry: THREE.BufferGeometry, name: string, vertex: number) =>
  new THREE.Vector3().fromBufferAttribute(geometry.getAttribute(name), vertex);

function fixture() {
  function part(name: string, points: number[]): SpectatorPart {
    const geometry = new THREE.BufferGeometry();
    geometry.name = name;
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute(
      "normal",
      new THREE.Float32BufferAttribute(
        points.map((_, i) => (i % 3 === 2 ? 1 : 0)),
        3,
      ),
    );
    return {
      geometry,
      lowGeometry: geometry.clone(),
      palette: [0x676767],
      material: new THREE.MeshStandardMaterial(),
    };
  }
  const parts = [
    part("SpectatorSkin", [-0.22, 0.58, 0.32, 0.22, 0.58, 0.32, 0, 1.18, 0.06]),
    part("SpectatorUniform", [0.13, 0.5, -0.04, 0.17, 0.45, 0.37, 0.19, 0.1, 0.36]),
    part("SpectatorFootwear", [0.17, 0, 0.4, 0.19, 0.1, 0.44, 0.2, 0.18, 0.37]),
  ];
  const group = new THREE.Group();
  const seats = Array.from({ length: 30 }, (_, index) => ({
    index,
    p: { x: index * 0.6, z: -24 },
    y: 2,
    yaw: 0,
  }));
  const crowd = createCrowd(group, { sectors: [seats], parts });
  const meshes = group.children as THREE.InstancedMesh[];
  return { parts, meshes, crowd };
}

describe("instanced crowd poses", () => {
  it("brings both palms together for applause and lifts them above the face on both LODs", () => {
    const { parts } = fixture();
    for (const geometry of [parts[0].geometry, parts[0].lowGeometry]) {
      const posed = (target: string, i: number) =>
        position(geometry, "position", i).add(position(geometry, target, i));
      const left = posed("crowdClap", 0),
        right = posed("crowdClap", 1);
      expect(left.distanceTo(right)).toBeLessThan(0.1);
      expect(left.y).toBeGreaterThan(0.96);
      expect(left.z).toBeGreaterThan(0.2);
      expect(posed("crowdLift", 0).y).toBeGreaterThan(1.4);
      expect(posed("crowdLift", 1).y).toBeGreaterThan(1.4);
      expect(position(geometry, "crowdClap", 2).length()).toBe(0);
    }
    expect(parts[1].geometry.getAttribute("crowdBody").getX(0)).toBe(1);
    expect(parts[1].geometry.getAttribute("crowdBody").getX(1)).toBe(0);
    expect(parts[1].geometry.getAttribute("crowdBody").getX(2)).toBe(0);
  });
  it("drives each animated sector with the same reversible clock without writing instances", () => {
    const { parts, meshes, crowd } = fixture();
    const versions = meshes.map((mesh) => mesh.instanceMatrix.version);
    let music: THREE.Vector3;
    const compile = (mesh: THREE.InstancedMesh) => {
      const material = mesh.material as THREE.MeshStandardMaterial;
      const program = {
        vertexShader: THREE.ShaderLib.standard.vertexShader,
        uniforms: {},
      } as Parameters<typeof material.onBeforeCompile>[0];
      material.onBeforeCompile(program, {} as THREE.WebGLRenderer);
      music = program.uniforms.crowdMusic.value as THREE.Vector3;
      expect(program.vertexShader).toContain("crowdPosition");
      return program.uniforms.crowdFrame.value as THREE.Vector4;
    };
    expect(meshes).toHaveLength(parts.length);
    expect(meshes[0].material).not.toBe(parts[0].material);
    expect((meshes[0].material as THREE.MeshStandardMaterial).side).toBe(THREE.DoubleSide);
    expect(parts[0].material.side).toBe(THREE.FrontSide);
    expect(meshes[2].material).toBe(parts[2].material);
    const frame = compile(meshes[0]);
    expect(compile(meshes[1])).toBe(frame);
    const pose = { time: 1240, anticipation: 0.6, reaction: -0.85, reducedMotion: false };
    crowd.setCrowdFrame({ ...pose, music: { ready: 1, clap: 0.82, cheer: 0.11 } });
    expect(music!.toArray()).toEqual([0.82, 0.11, 1]);
    crowd.setCrowdFrame(pose);
    expect(music!.toArray()).toEqual([0, 0, 0]);
    const original = frame.clone();
    expect(original.toArray()).toEqual([1.24, 0.6, -0.85, 2]);
    crowd.setCrowdFrame({ ...pose, time: 1400, reaction: 1 });
    expect(frame.equals(original)).toBe(false);
    crowd.setCrowdFrame(pose);
    expect(frame.equals(original)).toBe(true);
    crowd.setQuality("low");
    expect(frame.w).toBe(1);
    crowd.setCrowdFrame({ ...pose, reducedMotion: true });
    expect(frame.w).toBe(0);
    crowd.setQuality("ultra");
    expect(frame.w).toBe(0);
    crowd.setCrowdFrame({ ...pose, time: NaN, reaction: -3, anticipation: 9 });
    expect(frame.toArray()).toEqual([0, 1, -1, 2]);
    expect(meshes.map((mesh) => mesh.instanceMatrix.version)).toEqual(versions);
  });
});
