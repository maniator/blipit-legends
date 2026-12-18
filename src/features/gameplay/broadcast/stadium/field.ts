import * as THREE from "three";

import {
  BAG_SIZE,
  BAG_TOP,
  BOX_CENTER,
  BOX_CHALK,
  BOX_DIRT,
  BOX_HALF_WIDTH,
  INFIELD_HEIGHT,
  MOUND,
  MOUND_RADIUS,
  MOUND_TOP,
  moundClay,
  PLATE_HEIGHT,
} from "../model/field";
import { addGround, box, circlePoints, type GroundPoint, outfieldArc, point } from "./geometry";
import type { StadiumMaterials } from "./materials";

const BASE_DIAGONAL = 27.432 / Math.sqrt(2);

function lawn(group: THREE.Group, material: THREE.Material) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  for (let i = -25; i < 34; i++) {
    const start = i * 5.6;
    const end = start + 5.6;
    const tint = i % 2 === 0 ? 1 : 0.82;
    for (const [x, z] of [
      [-170, start],
      [-170, end],
      [170, end],
      [-170, start],
      [170, end],
      [170, start],
    ]) {
      positions.push(x, 0, z);
      colors.push(tint, tint, tint);
      uv.push(x / 1.4, z / 1.4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  group.add(mesh);
}

function chalkLine(
  group: THREE.Group,
  options: { from: GroundPoint; to: GroundPoint; material: THREE.Material; width?: number },
) {
  const { from, to, material, width = 0.08 } = options;
  const length = Math.hypot(to.x - from.x, to.z - from.z);
  const nx = ((to.z - from.z) / length) * width * 0.5;
  const nz = ((from.x - to.x) / length) * width * 0.5;
  addGround(group, {
    points: [
      point(from.x + nx, from.z + nz),
      point(to.x + nx, to.z + nz),
      point(to.x - nx, to.z - nz),
      point(from.x - nx, from.z - nz),
    ],
    elevation: BOX_CHALK,
    material,
  });
}

function batterBox(group: THREE.Group, options: { x: number; material: THREE.Material }) {
  const { x, material } = options;
  const corners = [
    point(x - BOX_HALF_WIDTH, -0.91),
    point(x + BOX_HALF_WIDTH, -0.91),
    point(x + BOX_HALF_WIDTH, 0.92),
    point(x - BOX_HALF_WIDTH, 0.92),
  ];
  for (let i = 0; i < corners.length; i++) {
    chalkLine(group, { from: corners[i], to: corners[(i + 1) % corners.length], material });
  }
}

function mound(group: THREE.Group, materials: StadiumMaterials) {
  // Surface rises from surrounding grass toward the rubber, without a cylinder edge.
  const profile = [new THREE.Vector2(0, MOUND[1])];
  for (let i = 0; i <= 10; i++) {
    const radius = MOUND_TOP + (MOUND_RADIUS - MOUND_TOP) * (i / 10);
    profile.push(new THREE.Vector2(radius, moundClay(radius)));
  }
  const geometry = new THREE.LatheGeometry(profile.reverse(), 64);
  const surface = new THREE.Mesh(geometry, materials.clay);
  surface.position.set(MOUND[0], 0, MOUND[2]);
  surface.receiveShadow = true;
  group.add(surface);
  box(group, {
    size: [0.61, 0.025, 0.153],
    at: [MOUND[0], MOUND[1] + 0.013, MOUND[2]],
    material: materials.chalk,
  });
}

export function createField(group: THREE.Group, materials: StadiumMaterials) {
  lawn(group, materials.turf);
  const arc = outfieldArc();
  const trackInside = arc.map((p) => {
    const ratio = 1 - 4.6 / Math.hypot(p.x, p.z);
    return point(p.x * ratio, p.z * ratio);
  });
  addGround(group, {
    points: [...arc, ...trackInside.reverse()],
    elevation: 0.018,
    material: materials.track,
  });

  // Dirt basepaths and skin on the outside of the infield grass.
  // The aerial camera cannot reliably resolve millimetres of depth between
  // overlapping surfaces. Use one common boundary instead.
  const elevation = INFIELD_HEIGHT;
  const inner = [point(0, 5.6), point(16.7, 19.4), point(0, 35.6), point(-16.7, 19.4)];
  const outerSkin = Array.from({ length: 53 }, (_, i) => {
    const a = -1.33 + (2.66 * i) / 52;
    return point(Math.sin(a) * 27.5, 18.44 + Math.cos(a) * 27.5);
  });
  addGround(group, {
    points: [
      point(-2.7, 1.8),
      point(-21.8, 19.4),
      ...outerSkin,
      point(21.8, 19.4),
      point(2.7, 1.8),
      point(0, -1.5),
    ],
    holes: [inner],
    elevation,
    material: materials.clay,
  });
  const infieldGrass = materials.turf.clone();
  infieldGrass.vertexColors = false;
  addGround(group, { points: inner, elevation, material: infieldGrass, tile: 1.4 });
  addGround(group, {
    points: circlePoints(point(0, 0), 3.8),
    elevation: BOX_DIRT,
    material: materials.clay,
  });
  mound(group, materials);

  for (const corner of [arc[0], arc[arc.length - 1]]) {
    chalkLine(group, { from: point(0, 0), to: corner, material: materials.chalk });
  }
  // Three-foot running lane beyond the midpoint of the first-base line.
  chalkLine(group, {
    from: point(-10.34, 9.05),
    to: point(-20.04, 18.75),
    material: materials.chalk,
  });
  for (const x of [-BOX_CENTER, BOX_CENTER]) batterBox(group, { x, material: materials.chalk });
  for (const x of [-0.55, 0.55]) {
    chalkLine(group, { from: point(x, -1.05), to: point(x, -2.3), material: materials.chalk });
  }
  addGround(group, {
    points: [
      point(-0.215, 0.215),
      point(0.215, 0.215),
      point(0.215, 0),
      point(0, -0.215),
      point(-0.215, 0),
    ],
    elevation: PLATE_HEIGHT,
    material: materials.chalk,
  });
  for (const p of [
    point(BASE_DIAGONAL, BASE_DIAGONAL),
    point(0, BASE_DIAGONAL * 2),
    point(-BASE_DIAGONAL, BASE_DIAGONAL),
  ]) {
    box(group, {
      size: [BAG_SIZE, 0.075, BAG_SIZE],
      at: [p.x, BAG_TOP - 0.075 / 2, p.z],
      material: materials.chalk,
      yaw: Math.PI / 4,
      shadow: true,
    });
  }
}
