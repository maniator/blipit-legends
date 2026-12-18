import * as THREE from "three";

import { beam, box, type GroundPoint, outfieldArc, outsideNormal, point } from "./geometry";
import type { StadiumMaterials } from "./materials";
import { outline, stadiumBowl } from "./stands";

type BoxSpec = {
  size: readonly [number, number, number];
  at: readonly [number, number, number];
  yaw?: number;
};

function batchBoxes(group: THREE.Group, material: THREE.Material, items: BoxSpec[]) {
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, items.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    dummy.scale.set(...item.size);
    dummy.position.set(...item.at);
    dummy.rotation.y = item.yaw ?? 0;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.receiveShadow = true;
  group.add(mesh);
}

function wallSegment(
  a: GroundPoint,
  b: GroundPoint,
  options: { height: number; depth: number; y: number },
): BoxSpec {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return {
    size: [Math.hypot(dx, dz) + 0.12, options.height, options.depth],
    at: [(a.x + b.x) / 2, options.y, (a.z + b.z) / 2],
    yaw: -Math.atan2(dz, dx),
  };
}

function walls(group: THREE.Group, materials: StadiumMaterials) {
  const arc = outfieldArc();
  const bowl = stadiumBowl();
  const concrete: BoxSpec[] = [];
  const padding: BoxSpec[] = [];
  const caps: BoxSpec[] = [];
  const foulCaps: BoxSpec[] = [];
  const rails: BoxSpec[] = [];
  const seams: BoxSpec[] = [];
  for (let i = 0; i < bowl.length; i++) {
    const a = bowl[i];
    const b = bowl[(i + 1) % bowl.length];
    const height = i < arc.length - 1 ? 3 : 1.1;
    padding.push(wallSegment(a, b, { height, depth: 0.38, y: height / 2 }));
    const cap = wallSegment(a, b, { height: 0.11, depth: 0.42, y: height });
    if (i < arc.length - 1) caps.push(cap);
    else foulCaps.push(cap);
    const normal = outsideNormal(a, b);
    seams.push({
      size: [0.09, height - 0.1, 0.41],
      at: [a.x, height / 2, a.z],
      yaw: Math.atan2(normal.x, normal.z),
    });
  }
  // Walkways, deck fascias and guardrails, outside foul territory.
  for (const [offset, y, h] of [
    [4, 1.25, 0.75],
    [19.7, 9.6, 2.1],
    [20.1, 13.05, 0.7],
    [29, 18.0, 1.25],
  ]) {
    const path = outline(bowl, offset);
    for (let i = 0; i < path.length; i++) {
      concrete.push(
        wallSegment(path[i], path[(i + 1) % path.length], { height: h, depth: 0.55, y }),
      );
      rails.push(
        wallSegment(path[i], path[(i + 1) % path.length], {
          height: 0.07,
          depth: 0.12,
          y: y + h / 2 + 0.8,
        }),
      );
    }
  }
  batchBoxes(group, materials.concrete, concrete);
  batchBoxes(group, materials.wall, padding);
  batchBoxes(group, materials.yellow, caps);
  batchBoxes(group, materials.canopy, foulCaps);
  batchBoxes(group, materials.rail, rails);
  batchBoxes(group, materials.wallSeam, seams);
}

function suites(group: THREE.Group, materials: StadiumMaterials) {
  const path = outline(stadiumBowl(), 20.0);
  const windows: BoxSpec[] = [];
  const frames: BoxSpec[] = [];
  const glass = new THREE.MeshStandardMaterial({
    color: 0x436c73,
    metalness: 0.28,
    roughness: 0.28,
  });
  const light = new THREE.MeshStandardMaterial({
    color: 0x83a7a5,
    metalness: 0.15,
    roughness: 0.52,
  });
  const awnings: BoxSpec[] = [];
  for (let i = 0; i < path.length; i++) {
    const a = path[i];
    const b = path[(i + 1) % path.length];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const segments = Math.max(1, Math.floor(length / 1.8));
    const normal = outsideNormal(a, b);
    for (let j = 0; j < segments; j++) {
      const t = (j + 0.5) / segments;
      const x = a.x + (b.x - a.x) * t - normal.x * 0.3;
      const z = a.z + (b.z - a.z) * t - normal.z * 0.3;
      const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
      windows.push({ size: [length / segments - 0.14, 1.45, 0.15], at: [x, 11.4, z], yaw });
      frames.push({ size: [0.09, 1.52, 0.2], at: [x, 11.4, z], yaw });
    }
    awnings.push(wallSegment(a, b, { height: 0.2, depth: 1.2, y: 12.35 }));
  }
  batchBoxes(group, glass, windows);
  batchBoxes(group, light, frames);
  batchBoxes(group, materials.canopy, awnings);
}

function dugouts(group: THREE.Group, materials: StadiumMaterials) {
  for (const sign of [-1, 1]) {
    const x = sign * 20;
    const z = 8.7;
    const yaw = (-sign * Math.PI) / 3.9;
    box(group, { size: [17, 1.35, 4], at: [x, 0.7, z], material: materials.dark, yaw });
    box(group, { size: [17.4, 0.24, 4.45], at: [x, 1.5, z], material: materials.canopy, yaw });
    box(group, { size: [16, 0.25, 0.55], at: [x, 0.5, z], material: materials.concrete, yaw });
    // Protected bullpen area outside the respective foul line.
    box(group, { size: [12, 0.9, 4.2], at: [sign * 54, 0.5, 39], material: materials.wall, yaw });
    box(group, {
      size: [11.6, 0.14, 3.8],
      at: [sign * 54, 1.01, 39],
      material: materials.clay,
      yaw,
    });
  }
}

function backstop(group: THREE.Group, materials: StadiumMaterials) {
  const points = [
    point(-18, -6),
    point(-12, -14),
    point(-5, -17.5),
    point(5, -17.5),
    point(12, -14),
    point(18, -6),
  ];
  const positions: number[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const width = Math.hypot(a.x - b.x, a.z - b.z);
    const height = 8.6;
    const segments = Math.ceil(width / 0.2);
    for (let n = 0; n <= segments; n++) {
      const t = n / segments;
      const x = a.x + (b.x - a.x) * t;
      const z = a.z + (b.z - a.z) * t;
      positions.push(x, 1.1, z, x, height, z);
    }
    for (let y = 1.1; y <= height; y += 0.2) positions.push(a.x, y, a.z, b.x, y, b.z);
    box(group, {
      size: [0.12, height, 0.12],
      at: [a.x, height / 2, a.z],
      material: materials.rail,
    });
    beam(group, {
      start: a,
      end: b,
      y: height,
      height: 0.06,
      depth: 0.06,
      material: materials.rail,
    });
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  group.add(
    new THREE.LineSegments(
      geometry,
      new THREE.LineBasicMaterial({ color: 0x495b58, transparent: true, opacity: 0.19 }),
    ),
  );
}

function poles(group: THREE.Group, materials: StadiumMaterials) {
  const arc = outfieldArc();
  for (const p of [arc[0], arc[arc.length - 1]]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.115, 13, 12), materials.yellow);
    pole.position.set(p.x, 6.5, p.z);
    group.add(pole);
    box(group, {
      size: [0.7, 10, 0.035],
      at: [p.x + Math.sign(p.x) * 0.38, 8, p.z],
      material: materials.yellow,
    });
  }
  // Stadium lights: six trussed towers with individual reflector heads.
  const lights: BoxSpec[] = [];
  const frames: BoxSpec[] = [];
  for (const [x, z] of [
    [-88, 87],
    [88, 87],
    [-58, 18],
    [58, 18],
    [-31, -31],
    [31, -31],
  ]) {
    frames.push({ size: [0.58, 38, 0.58], at: [x, 19, z] });
    frames.push({ size: [7.3, 3.5, 0.75], at: [x, 37.5, z] });
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 8; i++) {
        lights.push({ size: [0.72, 0.78, 0.28], at: [x - 3.15 + i * 0.9, 36.5 + row, z - 0.45] });
      }
    }
  }
  batchBoxes(group, materials.rail, frames);
  batchBoxes(group, materials.chalk, lights);
}

export function createArchitecture(group: THREE.Group, materials: StadiumMaterials) {
  walls(group, materials);
  suites(group, materials);
  dugouts(group, materials);
  backstop(group, materials);
  poles(group, materials);
}
