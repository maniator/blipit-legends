import * as THREE from "three";

import type { GroundPoint } from "./geometry";

export type Dimensions = readonly [number, number, number];
export interface Part {
  size: Dimensions;
  at: Dimensions;
  yaw?: number;
  tilt?: number;
  orientation?: THREE.Quaternion;
  tint?: number;
}

// One static draw per surface. No per-frame scene objects or textures per fixture.
export function batch(
  group: THREE.Group,
  name: string,
  material: THREE.Material,
  parts: Part[],
  geometry: THREE.BufferGeometry = new THREE.BoxGeometry(1, 1, 1),
) {
  const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
  mesh.name = name;
  const dummy = new THREE.Object3D();
  for (const [i, item] of parts.entries()) {
    dummy.scale.set(...item.size);
    dummy.position.set(...item.at);
    if (item.orientation) dummy.quaternion.copy(item.orientation);
    else dummy.rotation.set(item.tilt ?? 0, item.yaw ?? 0, 0, "YXZ");
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (item.tint !== undefined) mesh.setColorAt(i, new THREE.Color(item.tint));
  }
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function brace(start: Dimensions, end: Dimensions, thickness: number): Part {
  const axis = new THREE.Vector3(...end).sub(new THREE.Vector3(...start));
  return {
    size: [thickness, axis.length(), thickness],
    at: [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2, (start[2] + end[2]) / 2],
    orientation: new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      axis.normalize(),
    ),
  };
}

export interface NetPanel {
  a: GroundPoint;
  b: GroundPoint;
  low: number;
  high: number;
}

export function netting(
  group: THREE.Group,
  name: string,
  panels: NetPanel[],
  spacing: number,
  opacity: number,
) {
  const positions: number[] = [];
  for (const { a, b, low, high } of panels) {
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / spacing);
    for (let i = 0; i <= count; i++) {
      const x = a.x + ((b.x - a.x) * i) / count;
      const z = a.z + ((b.z - a.z) * i) / count;
      positions.push(x, low, z, x, high, z);
    }
    for (let h = low; h <= high; h += spacing) positions.push(a.x, h, a.z, b.x, h, b.z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0x394c48,
      transparent: true,
      opacity,
      depthWrite: false,
    }),
  );
  lines.name = name;
  group.add(lines);
}

export function installSigns(group: THREE.Group, signs: Part[]) {
  // Paint the lettering once. The fascia receives the same light as the wall.
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#163837";
  ctx.fillRect(0, 0, 1024, 192);
  ctx.fillStyle = "#d9b268";
  for (const y of [10, 176]) ctx.fillRect(10, y, 1004, 6);
  ctx.fillStyle = "#faf0d3";
  ctx.textAlign = "center";
  ctx.font = "bold 111px Georgia, serif";
  ctx.fillText("BLIPIT  LEGENDS", 512, 135, 952);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.76 });
  batch(group, "Legends signs", material, signs, new THREE.PlaneGeometry());
}
