import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { type GroundPoint, lerpPoint, outfieldArc, outsideNormal, point } from "./geometry";
import { type StadiumMaterials, type StadiumQuality, visualNoise } from "./materials";
import {
  createCrowd,
  divideSeats,
  type Seat,
  type SpectatorPart,
  visibleDetail,
} from "./spectators";
import { behindPlate } from "./spectators/attendance";
import { type Aisle, createBoxSeats } from "./spectators/section";
import { createSeatVisibility } from "./spectators/visibility";

export function stadiumBowl(): GroundPoint[] {
  return [
    ...outfieldArc(),
    point(-53, 43),
    point(-36, 23),
    point(-26, 7),
    point(-20, -9),
    point(-13, -17),
    point(-6, -20),
    point(6, -20),
    point(13, -17),
    point(20, -9),
    point(26, 7),
    point(36, 23),
    point(53, 43),
  ];
}

// Offset all adjoining faces with a miter join. Long stadium sections join without gaps.
export function outline(points: GroundPoint[], distance: number): GroundPoint[] {
  return points.map((p, i) => {
    const prev = outsideNormal(points[(i + points.length - 1) % points.length], p);
    const next = outsideNormal(p, points[(i + 1) % points.length]);
    const scale = distance / (1 + prev.x * next.x + prev.z * next.z);
    return point(p.x + (prev.x + next.x) * scale, p.z + (prev.z + next.z) * scale);
  });
}

interface Tier {
  offset: number;
  elevation: number;
  rows: number;
  depth: number;
  rise: number;
}

function createTerrace(
  group: THREE.Group,
  options: { path: GroundPoint[]; tier: Tier; material: THREE.Material; aisles?: Aisle[] },
): Seat[] {
  const { path, tier, material } = options;
  const positions: number[] = [];
  const uv: number[] = [];
  const seats: Seat[] = [];
  const quad = (
    a: GroundPoint,
    b: GroundPoint,
    c: GroundPoint,
    d: GroundPoint,
    ya: number,
    yb: number,
  ) => {
    const points = [
      [a.x, ya, a.z],
      [b.x, ya, b.z],
      [c.x, yb, c.z],
      [a.x, ya, a.z],
      [c.x, yb, c.z],
      [d.x, yb, d.z],
    ];
    for (const [x, y, z] of points) {
      positions.push(x, y, z);
      uv.push(x / 2, (z + y) / 2);
    }
  };
  for (let row = 0; row < tier.rows; row++) {
    const inner = outline(path, tier.offset + row * tier.depth);
    const outer = outline(path, tier.offset + (row + 1) * tier.depth);
    const y = tier.elevation + row * tier.rise;
    for (let i = 0; i < inner.length; i++) {
      const next = (i + 1) % inner.length;
      quad(inner[i], inner[next], outer[next], outer[i], y, y);
      quad(outer[i], outer[next], outer[next], outer[i], y, y + tier.rise);
      if (row === 0) quad(inner[i], inner[next], inner[next], inner[i], 0, y);
      const a = lerpPoint(inner[i], outer[i], 0.55);
      const b = lerpPoint(inner[next], outer[next], 0.55);
      const length = Math.hypot(a.x - b.x, a.z - b.z);
      const normal = outsideNormal(a, b);
      const count = Math.floor(length / 0.54);
      // The gap before column two is continuous at the miter, even when
      // longer outer rows pick up extra seats at the other end.
      if (options.aisles && count >= 10 && path[i].z <= -17) {
        const aisle = lerpPoint(a, b, 1 / count);
        if (!row)
          options.aisles.push({
            bottom: new THREE.Vector3(aisle.x, y, aisle.z),
            top: new THREE.Vector3(),
          });
        else if (row === tier.rows - 1) {
          const bottom = options.aisles.find((lane) => lane.top.y === 0);
          bottom?.top.set(aisle.x, y, aisle.z);
        }
      }
      for (let n = 0; n < count; n++) {
        // Radial aisles and gaps at stadium section edges.
        if (n === 0 || n === count - 1 || n % 16 === 0 || n % 16 === 1) continue;
        seats.push({
          p: lerpPoint(a, b, (n + 0.5) / count),
          y,
          yaw: Math.atan2(-normal.x, -normal.z),
          index: seats.length,
        });
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  group.add(mesh);
  return seats;
}

function createSeats(
  group: THREE.Group,
  options: { sectors: Seat[][]; material: THREE.MeshStandardMaterial },
) {
  const { sectors, material } = options;
  const backGeometry = new THREE.BoxGeometry(0.46, 0.42, 0.09);
  // Close crowd shots expose the under-seat gap. Merge the metal riser
  // into the cushion so it costs no extra draws or distant triangles.
  const cushionGeometry = mergeGeometries([
    new THREE.BoxGeometry(0.46, 0.09, 0.38),
    new THREE.BoxGeometry(0.12, 0.37, 0.16).translate(0, -0.22, -0.055),
  ]);
  // Far chair components retain their two orthogonal 3D surfaces but can
  // omit imperceptible thickness, reducing overview geometry.
  const backLow = new THREE.PlaneGeometry(0.46, 0.42);
  const cushionLow = new THREE.PlaneGeometry(0.46, 0.38).rotateX(-Math.PI / 2);
  material.side = THREE.DoubleSide;
  const batches: { backs: THREE.InstancedMesh; cushions: THREE.InstancedMesh }[] = [];
  const dummy = new THREE.Object3D();
  for (const seats of sectors) {
    const backs = new THREE.InstancedMesh(backGeometry, material, seats.length);
    const cushions = new THREE.InstancedMesh(cushionGeometry, material, seats.length);
    for (let i = 0; i < seats.length; i++) {
      const { p, y, yaw, index } = seats[i];
      dummy.rotation.y = yaw;
      dummy.position.set(p.x - Math.sin(yaw) * 0.15, y + 0.58, p.z - Math.cos(yaw) * 0.15);
      dummy.updateMatrix();
      backs.setMatrixAt(i, dummy.matrix);
      dummy.position.set(p.x, y + 0.4, p.z);
      dummy.updateMatrix();
      cushions.setMatrixAt(i, dummy.matrix);
      const tint = 0.76 + 0.24 * visualNoise(index, 13);
      const color = new THREE.Color(tint, tint, tint);
      backs.setColorAt(i, color);
      cushions.setColorAt(i, color);
    }
    backs.computeBoundingSphere();
    cushions.computeBoundingSphere();
    backs.receiveShadow = true;
    cushions.receiveShadow = true;
    group.add(backs, cushions);
    batches.push({ backs, cushions });
  }
  return {
    geometries: [backGeometry, cushionGeometry, backLow, cushionLow],
    setView(camera: THREE.PerspectiveCamera, quality: StadiumQuality) {
      for (const { backs, cushions } of batches) {
        const close = visibleDetail(camera, backs.boundingSphere!.center, quality);
        backs.geometry = close ? backGeometry : backLow;
        cushions.geometry = close ? cushionGeometry : cushionLow;
      }
    },
  };
}

export function createStands(
  group: THREE.Group,
  options: { materials: StadiumMaterials; quality: StadiumQuality; spectators: SpectatorPart[] },
) {
  const { materials, quality } = options;
  const path = stadiumBowl();
  const tier = { offset: 4, elevation: 1.45, rows: 18, depth: 0.82, rise: 0.43 };
  const aisles: Aisle[] = [];
  const lower = createTerrace(group, { path, tier, material: materials.concrete, aisles });
  // The upper seating bowl creates a recognizable two-deck silhouette and keeps the field compact.
  const upper = createTerrace(group, {
    path,
    tier: { offset: 20.2, elevation: 13.1, rows: 10, depth: 0.84, rise: 0.46 },
    material: materials.concrete,
  });
  const seats = [...lower, ...upper.map((seat) => ({ ...seat, index: seat.index + lower.length }))];
  const sectors = divideSeats(seats);
  const chairs = createSeats(group, { sectors, material: materials.seat });
  const crowd = createCrowd(group, {
    sectors: divideSeats(seats.filter((seat) => !behindPlate(seat))),
    parts: options.spectators,
  });
  const boxes = createBoxSeats(group, lower.filter(behindPlate), aisles);
  const visibility = createSeatVisibility(group, [...crowd.seatedBatches, ...boxes.seatedBatches]);
  function setQuality(value: StadiumQuality) {
    crowd.setQuality(value);
    boxes.setQuality(value);
    visibility.captureAttendance();
  }
  setQuality(quality);
  return {
    geometries: [...chairs.geometries, ...boxes.geometries],
    boxes,
    setQuality,
    setCrowdFrame(frame: Parameters<typeof crowd.setCrowdFrame>[0]) {
      crowd.setCrowdFrame(frame);
      boxes.setCrowdFrame(frame);
    },
    setView(camera: THREE.PerspectiveCamera, quality: StadiumQuality) {
      chairs.setView(camera, quality);
      crowd.setView(camera);
      boxes.setView(camera);
      visibility.setView(camera);
    },
  };
}
