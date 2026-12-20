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

function lawn(group: THREE.Group, materials: StadiumMaterials, track: GroundPoint[]) {
  const turf: number[] = [];
  const dirt: number[] = [];
  const colors: number[] = [];

  // Both surfaces share the ball and cleat plane. Split each mowing stripe
  // at the track corners so the boundary is straight within each strip.
  const stripes = Array.from({ length: 60 }, (_, i) => (i - 25) * 5.6);
  const rows = [...new Set([...stripes, ...track.map((p) => p.z)])].sort((a, b) => a - b);
  for (let i = 1; i < rows.length; i++) {
    const near = rows[i - 1];
    const far = rows[i];
    const mid = (near + far) / 2;
    const tint = Math.floor(mid / 5.6) % 2 === 0 ? 1 : 0.82;
    const cuts = [
      { near: -170, far: -170 },
      { near: 170, far: 170 },
    ];
    for (const [j, a] of track.entries()) {
      const b = track[(j + 1) % track.length];
      if (mid <= Math.min(a.z, b.z) || mid >= Math.max(a.z, b.z)) continue;
      const xAt = (z: number) => {
        if (z === a.z) return a.x;
        if (z === b.z) return b.x;
        return a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
      };
      cuts.push({ near: xAt(near), far: xAt(far) });
    }
    cuts.sort((a, b) => a.near + a.far - b.near - b.far);
    // Each crossing alternates grass and dirt. Include corners where the
    // track starts or ends on the neighbouring strip to avoid T-junctions.
    for (let j = 1; j < cuts.length; j++) {
      const left = cuts[j - 1];
      const right = cuts[j];
      const positions = j % 2 ? turf : dirt;
      function fan(z: number, start: number, end: number, x: number, opposite: number) {
        const split = track
          .filter((p) => p.z === z && p.x > start && p.x < end)
          .map((p) => p.x)
          .sort((a, b) => a - b);
        for (const next of [...split, end]) {
          if (next === start) continue;
          positions.push(x, 0, opposite);
          if (z === far) positions.push(start, 0, z, next, 0, z);
          else positions.push(next, 0, z, start, 0, z);
          if (positions === turf) {
            for (let k = 0; k < 3; k++) colors.push(tint, tint, tint);
          }
          start = next;
        }
      }
      fan(far, left.far, right.far, left.near, near);
      fan(near, left.near, right.near, right.far, far);
    }
  }

  for (const positions of [turf, dirt]) {
    const grass = positions === turf;
    const geometry = new THREE.BufferGeometry();
    const uv: number[] = [];
    for (let i = 0; i < positions.length; i += 3) {
      uv.push(positions[i] / (grass ? 1.4 : 2), positions[i + 2] / (grass ? 1.4 : -2));
    }
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    if (grass) geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, grass ? materials.turf : materials.track);
    mesh.receiveShadow = true;
    group.add(mesh);
  }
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
  const arc = outfieldArc();
  const trackInside = arc.map((p) => {
    const ratio = 1 - 4.6 / Math.hypot(p.x, p.z);
    return point(p.x * ratio, p.z * ratio);
  });
  lawn(group, materials, [...arc, ...trackInside.reverse()]);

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
