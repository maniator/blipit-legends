import * as THREE from "three";
import { expect, it } from "vitest";

import { createSeatVisibility } from "./visibility";

function example() {
  const group = new THREE.Group();
  const camera = new THREE.PerspectiveCamera(12, 1, 0.1, 20);
  const address = new THREE.InstancedBufferAttribute(new Float32Array([7, 10, 4, 12, 3, 14]), 2);
  const parts = Array.from({ length: 3 }, (_, p) => {
    const geometry = new THREE.BoxGeometry();
    if (!p) geometry.setAttribute("fanAddress", address);
    const mesh = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial(), 3);
    for (let i = 0; i < 3; i++) {
      mesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 1) * 7, 0, 0));
      if (p) mesh.setColorAt(i, new THREE.Color(i / 4, p / 4, 1));
    }
    mesh.computeBoundingSphere();
    mesh.boundingSphere!.radius += 1.4;
    group.add(mesh);
    return mesh;
  });
  const visibility = createSeatVisibility(group, [[parts[0]], parts.slice(1), []]);
  function show(x: number, y = 1) {
    camera.position.set(x, y, 6);
    camera.lookAt(x, y, 0);
    camera.updateMatrixWorld();
    visibility.setView(camera);
  }
  function attendance(n: number) {
    for (const mesh of parts) mesh.count = n;
    visibility.captureAttendance();
  }
  return { group, parts, address, show, attendance, camera };
}

it("preserves palette, motion and body-part alignment after a pan and return", () => {
  const { parts, address, show } = example();
  for (const i of [1, 2, 0, 2, 1]) {
    const x = (i - 1) * 7;
    show(x);
    expect([address.getX(0), address.getY(0)]).toEqual(
      [
        [7, 10],
        [4, 12],
        [3, 14],
      ][i],
    );
    for (const [p, part] of parts.entries()) {
      expect(part.count).toBe(1);
      const matrix = new THREE.Matrix4();
      part.getMatrixAt(0, matrix);
      expect(matrix.elements[12]).toBe(x);
      if (p) {
        const color = new THREE.Color();
        part.getColorAt(0, color);
        expect(color.toArray()).toEqual([i / 4, p / 4, 1]);
      }
    }
    const versions = parts.map((part) => part.instanceMatrix.version);
    const appearance = address.version;
    show(x);
    show(x + 0.03);
    expect(parts.map((part) => part.instanceMatrix.version)).toEqual(versions);
    expect(address.version).toBe(appearance);
  }
});

it("reapplies attendance at the same camera and keeps raised hands inside the view", () => {
  const { group, parts, show, attendance } = example();
  show(7);
  const counts = () => parts.map((m) => m.count);
  expect(counts()).toEqual([1, 1, 1]);
  attendance(2);
  show(7);
  expect(counts()).toEqual([0, 0, 0]);
  attendance(3);
  show(7);
  expect(counts()).toEqual([1, 1, 1]);
  show(7, 3.05);
  expect(counts()).toEqual([1, 1, 1]);
  group.position.x = 3.5;
  show(7, 3.05);
  expect(counts()).toEqual([0, 0, 0]);
  group.position.x = 0;
  show(7, 3.05);
  expect(counts()).toEqual([1, 1, 1]);
});

it("does no packing for hidden sectors and can resume them after the camera returns", () => {
  const { parts, show } = example();
  for (const mesh of parts) mesh.visible = false;
  show(-7);
  expect(parts.every((m) => !m.instanceMatrix.version)).toBe(true);
  show(500);
  for (const mesh of parts) mesh.visible = true;
  show(0);
  expect(parts.every((m) => m.count === 1 && m.instanceMatrix.version === 1)).toBe(true);
});

it("retains edge seats for a small centered zoom, then refreshes on a larger zoom or wider view", () => {
  const { camera, parts, show } = example();
  function counts(fov: number) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
    show(2.28);
    return parts.map((p) => p.count);
  }
  expect(counts(12)).toEqual([1, 1, 1]);
  expect(counts(11.7)).toEqual([1, 1, 1]);
  expect(counts(11.1)).toEqual([0, 0, 0]);
  expect(counts(12)).toEqual([1, 1, 1]);
});

it("refreshes on attendance changes and an off-center projection during a zoom", () => {
  const { camera, parts, show, attendance } = example();
  show(2.28);
  camera.fov = 11.7;
  camera.updateProjectionMatrix();
  show(2.28);
  expect(parts[0].count).toBe(1);
  attendance(3);
  show(2.28);
  expect(parts[0].count).toBe(0);
  camera.setViewOffset(100, 100, -25, 0, 100, 100);
  show(2.28);
  expect(parts[0].count).toBe(1);
  camera.fov = 11.5;
  camera.setViewOffset(100, 100, 25, 0, 100, 100);
  show(2.28);
  expect(parts[0].count).toBe(0);
});
