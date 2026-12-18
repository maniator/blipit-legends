import * as THREE from "three";

import { type GroundPoint, lerpPoint, outfieldArc, outsideNormal, point } from "./geometry";
import { createLightingTowers } from "./lightingTowers";
import { type StadiumMaterials, visualNoise } from "./materials";
import type { SpectatorPart } from "./spectators";
import { outline, stadiumBowl } from "./stands";
import { createTeamAreas } from "./teamAreas";
import { batch, installSigns, type NetPanel, netting, type Part } from "./venueParts";

function wallSegment(
  a: GroundPoint,
  b: GroundPoint,
  options: { height: number; depth: number; y: number },
): Part {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  return {
    size: [Math.hypot(dx, dz) + 0.12, options.height, options.depth],
    at: [(a.x + b.x) / 2, options.y, (a.z + b.z) / 2],
    yaw: -Math.atan2(dz, dx),
  };
}

function walls(group: THREE.Group, materials: StadiumMaterials, signs: Part[]) {
  const arc = outfieldArc();
  const bowl = stadiumBowl();
  const concrete: Part[] = [];
  const padding: Part[] = [];
  const caps: Part[] = [];
  const foulCaps: Part[] = [];
  const rails: Part[] = [];
  const seams: Part[] = [];
  for (let i = 0; i < bowl.length; i++) {
    const a = bowl[i];
    const b = bowl[(i + 1) % bowl.length];
    const height = i < arc.length - 1 ? 3 : 1.1;
    const count = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 1.65);
    const normal = outsideNormal(a, b);
    const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
    for (let j = 0; j < count; j++) {
      const start = lerpPoint(a, b, j / count),
        end = lerpPoint(a, b, (j + 1) / count);
      const pad = wallSegment(start, end, { height, depth: 0.38, y: height / 2 });
      padding.push({
        ...pad,
        size: [pad.size[0] - 0.125, height, 0.38],
        tint: visualNoise(i, j) < 0.5 ? 0xf7f3ed : 0xffffff,
      });
      seams.push({ size: [0.028, height - 0.04, 0.398], at: [start.x, height / 2, start.z], yaw });
    }
    if ([6, 12, 23, 29].includes(i)) {
      const mid = lerpPoint(a, b, 0.5);
      signs.push({
        size: [4.35, 0.91, 1],
        at: [mid.x - 0.205 * normal.x, 1.55, mid.z - 0.205 * normal.z],
        yaw,
      });
    }
    const cap = wallSegment(a, b, { height: 0.11, depth: 0.42, y: height });
    if (i < arc.length - 1) caps.push(cap);
    else foulCaps.push(cap);
  }
  // Walkways, deck fascias and guardrails, outside foul territory.
  const clearPanels: Part[] = [];
  for (const [offset, y, h] of [
    [4, 1.25, 0.75],
    [19.7, 9.6, 2.1],
    [20.1, 13.05, 0.7],
    [29, 18.0, 1.25],
  ]) {
    const path = outline(bowl, offset);
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length];
      // A solid cap crosses the eye line of front-row children in the
      // center-field shot. Use clear backstop panels at the same height.
      const backstop = offset === 4 && (a.z + b.z) / 2 < -16;
      const post = backstop ? 0.021 : 0.055;
      const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 2.6);
      const spans = backstop && a.x * b.x < 0 && count % 2 === 0 ? count + 1 : count;
      for (let k = 0; k < spans; k++) {
        const p = lerpPoint(a, b, k / spans);
        rails.push({ size: [post, 0.83, post], at: [p.x, y + h / 2 + 0.41, p.z] });
      }
      concrete.push(
        wallSegment(path[i], path[(i + 1) % path.length], { height: h, depth: 0.55, y }),
      );
      if (backstop) {
        clearPanels.push(wallSegment(a, b, { height: 0.83, depth: 0.02, y: y + h / 2 + 0.415 }));
        continue;
      }
      rails.push(
        wallSegment(path[i], path[(i + 1) % path.length], {
          height: 0.07,
          depth: 0.12,
          y: y + h / 2 + 0.8,
        }),
      );
    }
  }
  batch(group, "Tier fascias", materials.concrete, concrete);
  batch(group, "Wall padding", materials.wall, padding);
  batch(group, "Home run stripe", materials.yellow, caps);
  batch(group, "Foul territory coping", materials.canopy, foulCaps);
  batch(group, "Guardrails", materials.rail, rails);
  batch(
    group,
    "Backstop glass",
    new THREE.MeshBasicMaterial({
      color: 0x9bccda,
      transparent: true,
      opacity: 0.055,
      depthWrite: false,
    }),
    clearPanels,
  );
  batch(group, "Panel seams", materials.wallSeam, seams);
}

function suites(group: THREE.Group, materials: StadiumMaterials) {
  const path = outline(stadiumBowl(), 20.0);
  const windows: Part[] = [];
  const frames: Part[] = [];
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
  const awnings: Part[] = [];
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
      windows.push({
        size: [length / segments - 0.125, 1.45, 0.15],
        at: [x, 11.4, z],
        yaw,
        tint: visualNoise(i, j, 114) > 0.5 ? 0xeee2d8 : 0xcbe0e6,
      });
      const mullion = lerpPoint(a, b, j / segments);
      frames.push({
        size: [0.14, 1.62, 0.22],
        at: [mullion.x - normal.x * 0.3, 11.4, mullion.z - normal.z * 0.3],
        yaw,
      });
    }
    awnings.push(wallSegment(a, b, { height: 0.2, depth: 1.2, y: 12.35 }));
  }
  batch(group, "Suite windows", glass, windows);
  batch(group, "Window mullions", light, frames);
  batch(group, "Suite awnings", materials.canopy, awnings);
}

function backstop(group: THREE.Group, materials: StadiumMaterials, signs: Part[]) {
  const points = [
    point(-35.6, 23),
    point(-25.7, 7),
    point(-18, -6),
    point(-12, -14),
    point(-5, -17.5),
    point(5, -17.5),
    point(12, -14),
    point(18, -6),
    point(25.7, 7),
    point(35.6, 23),
  ];
  const panels: NetPanel[] = [],
    supports: Part[] = [],
    pads: Part[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    const high = 8.6;
    panels.push({ a, b, low: 1.1, high });
    supports.push(
      { size: [0.105, high, 0.105], at: [a.x, high / 2, a.z] },
      wallSegment(a, b, { height: 0.044, depth: 0.044, y: high }),
    );
    if (i === points.length - 2)
      supports.push({ size: [0.105, high, 0.105], at: [b.x, high / 2, b.z] });
    if (i >= 2 && i <= 6) {
      const count = Math.ceil(Math.hypot(a.x - b.x, a.z - b.z) / 1.4);
      for (let j = 0; j < count; j++) {
        const panel = wallSegment(lerpPoint(a, b, j / count), lerpPoint(a, b, (j + 1) / count), {
          height: 1.1,
          depth: 0.35,
          y: 0.55,
        });
        pads.push({ ...panel, size: [panel.size[0] - 0.138, 1.1, 0.35] });
      }
      supports.push(wallSegment(a, b, { height: 0.065, depth: 0.37, y: 1.12 }));
    }
  }
  for (const x of [-2.52, 2.52]) signs.push({ size: [4.45, 0.83, 1], at: [x, 0.55, -17.315] });
  batch(group, "Backstop padding", materials.wallSeam, pads);
  batch(group, "Backstop posts", materials.rail, supports);
  netting(group, "Backstop net", panels, 0.17, 0.155);
}

function poles(group: THREE.Group, materials: StadiumMaterials) {
  const arc = outfieldArc();
  const masts: Part[] = [],
    lattice: Part[] = [];
  for (const [base, neighbor] of [
    [arc[0], arc[1]],
    [arc[arc.length - 1], arc[arc.length - 2]],
  ]) {
    // Perforated yellow screen on the fair side of each pole.
    const angle = Math.atan2(neighbor.z - base.z, neighbor.x - base.x);
    const u = Math.cos(angle),
      v = Math.sin(angle);
    masts.push({ size: [1, 1, 1], at: [base.x, 7.5, base.z] });
    for (let i = 0; i < 8; i++) {
      const d = 0.11 + i * 0.11;
      lattice.push({ size: [0.035, 11.9, 0.035], at: [base.x + d * u, 9, base.z + d * v] });
    }
    for (let h = 3.2; h <= 15; h += 0.3) {
      lattice.push({
        size: [0.89, 0.025, 0.04],
        at: [base.x + 0.445 * u, h, base.z + 0.445 * v],
        yaw: -angle,
      });
    }
  }
  batch(
    group,
    "Foul poles",
    materials.yellow,
    masts,
    new THREE.CylinderGeometry(0.075, 0.123, 15, 12),
  );
  batch(group, "Fair-side screens", materials.yellow, lattice);
}

export function createArchitecture(
  group: THREE.Group,
  materials: StadiumMaterials,
  spectators: SpectatorPart[] = [],
) {
  const signs: Part[] = [];
  walls(group, materials, signs);
  suites(group, materials);
  createTeamAreas(group, materials, spectators, signs);
  backstop(group, materials, signs);
  poles(group, materials);
  createLightingTowers(group, materials);
  installSigns(group, signs);
}
