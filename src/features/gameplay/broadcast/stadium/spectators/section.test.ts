import * as THREE from "three";
import { expect, it, vi } from "vitest";

import { planAttendance, styles } from "./attendance";
import { createBoxSeats } from "./section";

const seats = Array.from({ length: 360 }, (_, index) => ({
  index,
  p: { x: ((index % 30) - 15) * 0.54, z: -24 - Math.floor(index / 30) * 0.82 },
  y: 1.45 + Math.floor(index / 30) * 0.43,
  yaw: 0,
}));

it("keeps contiguous parties, children and independent empty seats stable across density changes", () => {
  const crowd = planAttendance(seats);
  expect(crowd).toEqual(planAttendance(seats));
  expect(new Set(crowd.map((p) => p.style.team)).size).toBe(3);
  expect(new Set(crowd.map((p) => p.style.age)).size).toBe(4);
  expect(new Set(crowd.map((p) => p.style.prop)).size).toBe(7);
  expect(new Set(styles.map((p) => p.shirt)).size).toBe(4);
  expect(new Set(styles.map((p) => p.build)).size).toBe(4);
  expect(crowd.filter((p) => p.priority > 0.86).length).toBeGreaterThan(3);
  expect(crowd.some((p) => p.companion === 0)).toBe(true);
  for (const [i, member] of crowd.entries()) {
    if (member.companion) {
      const nearby = crowd[i + member.companion];
      expect(nearby.priority).toBe(member.priority);
      expect(nearby.seat.y).toBe(member.seat.y);
      expect(nearby.style.team).toBe(member.style.team);
    }
    if (member.style.age === "child") expect(crowd[i - 1].priority).toBe(member.priority);
  }
});

it("uploads a single reversible pose texture and culls idle, distant and reduced-motion work", () => {
  const group = new THREE.Group();
  const boxes = createBoxSeats(group, seats, [
    { bottom: new THREE.Vector3(0, 1, -23), top: new THREE.Vector3(0, 7, -37) },
  ]);
  const camera = new THREE.PerspectiveCamera(26, 1.8, 0.5, 400);
  camera.position.set(0, 4, 26);
  camera.lookAt(0, 4, -24);
  const sample = { time: 1200, reaction: 0.7, anticipation: 0.2, reducedMotion: false };
  boxes.setQuality("low");
  boxes.setCrowdFrame(sample);
  boxes.setView(camera);
  const meshes = group.children as THREE.InstancedMesh[];
  const seated = meshes.filter((m) => m.name === "Box seats");
  const count = () => seated.reduce((n, m) => n + m.count, 0);
  const low = count();
  const mesh = seated[0];
  const geometry = mesh.geometry;
  const shader = {
    vertexShader: THREE.ShaderLib.standard.vertexShader,
    uniforms: {},
  } as Parameters<THREE.Material["onBeforeCompile"]>[0];
  (mesh.material as THREE.Material).onBeforeCompile(shader, {} as THREE.WebGLRenderer);
  expect(shader.vertexShader).toContain("mat4 fanPose");
  const poses = shader.uniforms.fanBones.value as THREE.DataTexture;
  const palette = shader.uniforms.fanPalette.value as THREE.DataTexture;
  const release = vi.spyOn(poses, "dispose");
  const drop = vi.spyOn(palette, "dispose");
  const version = poses.version;
  boxes.setView(camera);
  expect(poses.version).toBe(version);
  boxes.setQuality("high");
  boxes.setView(camera);
  expect(count()).toBeGreaterThan(low);
  expect(mesh.geometry).not.toBe(geometry);
  const pose = () => Array.from(poses.image.data as Float32Array);
  const start = pose();
  boxes.setCrowdFrame({ ...sample, time: 3333, stretch: 1 });
  boxes.setView(camera);
  expect(pose()).not.toEqual(start);
  boxes.setCrowdFrame(sample);
  boxes.setView(camera);
  expect(pose()).toEqual(start);
  const active = poses.version;
  camera.lookAt(0, 4, 50);
  boxes.setCrowdFrame({ ...sample, time: 2000 });
  boxes.setView(camera);
  expect(poses.version).toBe(active);
  expect(meshes.every((m) => !m.visible)).toBe(true);
  boxes.setCrowdFrame({ ...sample, reducedMotion: true });
  camera.lookAt(0, 4, -24);
  boxes.setView(camera);
  expect(meshes.find((m) => m.name === "Aisle")?.visible).toBe(false);
  boxes.dispose();
  expect(release).toHaveBeenCalledOnce();
  expect(drop).toHaveBeenCalledOnce();
});
