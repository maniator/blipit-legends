import * as THREE from "three";

export interface GroundPoint {
  x: number;
  z: number;
}

export type Seat = { p: GroundPoint; y: number; yaw: number; index: number };

export const point = (x: number, z: number): GroundPoint => ({ x, z });

export function outsideNormal(a: GroundPoint, b: GroundPoint): GroundPoint {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  return point(dz / length, -dx / length);
}

export function addGround(
  group: THREE.Group,
  options: {
    points: GroundPoint[];
    holes?: GroundPoint[][];
    elevation: number;
    material: THREE.Material;
    tile?: number;
  },
): THREE.Mesh {
  const { points, elevation, material, tile = 2 } = options;
  const shape = new THREE.Shape(points.map((p) => new THREE.Vector2(p.x, -p.z)));
  for (const hole of options.holes ?? []) {
    shape.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(p.x, -p.z))));
  }
  const geometry = new THREE.ShapeGeometry(shape);
  const uv = geometry.getAttribute("uv");
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, positions.getX(i) / tile, positions.getY(i) / tile);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = elevation;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

export function box(
  group: THREE.Group,
  options: {
    size: readonly [number, number, number];
    at: readonly [number, number, number];
    material: THREE.Material;
    yaw?: number;
    shadow?: boolean;
  },
): THREE.Mesh {
  const { size, at, material, yaw = 0, shadow = false } = options;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at);
  mesh.rotation.y = yaw;
  mesh.receiveShadow = true;
  mesh.castShadow = shadow;
  group.add(mesh);
  return mesh;
}

export function beam(
  group: THREE.Group,
  options: {
    start: GroundPoint;
    end: GroundPoint;
    y: number;
    height: number;
    depth: number;
    material: THREE.Material;
  },
): THREE.Mesh {
  const { start, end, y, height, depth, material } = options;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  return box(group, {
    size: [Math.hypot(dx, dz) + 0.03, height, depth],
    at: [(start.x + end.x) / 2, y, (start.z + end.z) / 2],
    yaw: -Math.atan2(dz, dx),
    material,
  });
}

export function circlePoints(center: GroundPoint, radius: number, segments = 48): GroundPoint[] {
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return point(center.x + Math.sin(a) * radius, center.z + Math.cos(a) * radius);
  });
}

export function outfieldArc(): GroundPoint[] {
  return Array.from({ length: 37 }, (_, index) => {
    const angle = ((18 - index) / 18) * (Math.PI / 4);
    // Original ballpark: 315-foot corners, 400-foot center.
    const radius = 121.92 - 25.91 * Math.pow(Math.abs(angle) / (Math.PI / 4), 1.7);
    return point(Math.sin(angle) * radius, Math.cos(angle) * radius);
  });
}

export function lerpPoint(a: GroundPoint, b: GroundPoint, fraction: number): GroundPoint {
  return point(a.x + (b.x - a.x) * fraction, a.z + (b.z - a.z) * fraction);
}
