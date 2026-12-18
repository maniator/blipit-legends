import * as THREE from "three";

import { loadModel } from "../cache/loadAssets";
import { createCrowdMotion } from "./crowdMotion";
import { prepareCrowdPoses } from "./crowdPoses";
import type { GroundPoint } from "./geometry";
import { disposeMaterials, type StadiumQuality, visualNoise } from "./materials";
import { planAttendance } from "./spectators/attendance";

export type Seat = { p: GroundPoint; y: number; yaw: number; index: number };
export interface SpectatorPart {
  geometry: THREE.BufferGeometry;
  lowGeometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  palette: readonly number[];
}

const palettes: Record<string, readonly number[]> = {
  SpectatorSkin: [0xe1b898, 0xc38c6c, 0x986342, 0xa77758, 0x754d3c, 0xe7c6aa],
  SpectatorUniform: [0xdbd8cf, 0x536f89, 0x982e38, 0x1f3f52, 0x353633, 0xda9752, 0xf0efe7],
  SpectatorEyes: [0x564836, 0x596d72, 0x554c46],
  SpectatorHair: [0x3a2820, 0x252323, 0x6c4d32, 0x877053, 0x4d4138],
  SpectatorFootwear: [0x272a2d, 0xb5b5ae, 0x343435],
};

async function readParts(file: string, signal?: AbortSignal) {
  const template = await loadModel(
    import.meta.env.BASE_URL + "broadcast/stadium/v1/" + file,
    signal,
  );
  const meshes = new Map<string, THREE.BufferGeometry>();
  const originals = new Set<THREE.Material>();
  template.scene.updateMatrixWorld(true);
  template.scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const sourceMaterials = Array.isArray(child.material) ? child.material : [child.material];
    sourceMaterials.forEach((material) => originals.add(material));
    if (signal?.aborted) {
      child.geometry.dispose();
      return;
    }
    const geometry = child.geometry.clone();
    geometry.applyMatrix4(child.matrixWorld);
    geometry.name = child.name;
    child.geometry.dispose();
    meshes.set(child.name, geometry);
  });
  disposeMaterials(originals);
  signal?.throwIfAborted();
  if (Object.keys(palettes).some((name) => !meshes.has(name))) {
    meshes.forEach((geometry) => geometry.dispose());
    throw new Error("Required spectator geometry could not be loaded");
  }
  return meshes;
}

export async function loadSpectatorParts(signal?: AbortSignal): Promise<SpectatorPart[]> {
  const results = await Promise.allSettled([
    readParts("spectator.glb", signal),
    readParts("spectator-low.glb", signal),
  ]);
  if (signal?.aborted || results[0].status !== "fulfilled" || results[1].status !== "fulfilled") {
    for (const result of results) {
      if (result.status === "fulfilled") result.value.forEach((geometry) => geometry.dispose());
    }
    signal?.throwIfAborted();
    throw new Error("Required spectator LOD assets could not be loaded");
  }
  const high = results[0].value;
  const low = results[1].value;
  return Object.entries(palettes).map(([name, palette]) => ({
    geometry: high.get(name)!,
    lowGeometry: low.get(name)!,
    material: new THREE.MeshStandardMaterial({ roughness: 0.78 }),
    palette,
  }));
}

export function visibleDetail(
  camera: THREE.PerspectiveCamera,
  position: THREE.Vector3,
  quality: StadiumQuality,
) {
  const distance = camera.position.distanceTo(position);
  const frustumHeight = Math.max(
    1,
    2 * distance * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)),
  );
  return 1.1 / frustumHeight > (quality === "low" ? 0.042 : 0.026);
}

export function divideSeats(seats: Seat[]): Seat[][] {
  // Frustum-cull independent sector batches. A tight pitching shot should not
  // process the whole stadium's spectators and chairs.
  const groups = Array.from({ length: 16 }, () => [] as Seat[]);
  for (const seat of seats) {
    const angle = Math.atan2(seat.p.x, seat.p.z - 42) + Math.PI;
    groups[Math.min(15, Math.floor((angle / (2 * Math.PI)) * 16))].push(seat);
  }
  return groups.filter((group) => group.length > 0);
}

export function createCrowd(
  group: THREE.Group,
  options: { sectors: Seat[][]; parts: SpectatorPart[] },
) {
  const { sectors, parts } = options;
  const motion = createCrowdMotion();
  const materials = parts.map((part) => {
    if (part.geometry.name === "SpectatorFootwear") return part.material;
    prepareCrowdPoses(part.geometry);
    prepareCrowdPoses(part.lowGeometry);
    const material = motion.material(part.material, part.geometry.name === "SpectatorUniform");
    // The most decimated head and hair meshes are open shells. Keep their
    // silhouettes intact from either viewing direction, including the far LOD.
    if (part.geometry.name === "SpectatorSkin" || part.geometry.name === "SpectatorHair")
      material.side = THREE.DoubleSide;
    return material;
  });
  const batches: {
    meshes: THREE.InstancedMesh[];
    total: number;
    capacity: number;
    close: boolean;
  }[] = [];
  const dummy = new THREE.Object3D();
  for (const sector of sectors) {
    const close = sector.some((seat) => seat.p.z < 4);
    const maxDensity = close ? 0.82 : 0.62;
    const priority = planAttendance(sector).sort((a, b) => a.priority - b.priority);
    const occupied = priority.slice(0, Math.ceil(priority.length * maxDensity));
    const meshes = parts.map(
      (part, i) => new THREE.InstancedMesh(part.geometry, materials[i], occupied.length),
    );
    for (let i = 0; i < occupied.length; i++) {
      const {
        seat: { p, y, yaw, index },
        style,
      } = occupied[i];
      const height = style.age === "child" ? 0.71 : style.age === "teen" ? 0.9 : 1;
      const scale = height * (0.79 + visualNoise(index, 82) * 0.16);
      dummy.rotation.y = yaw + (visualNoise(index, 47) - 0.5) * 0.24;
      dummy.scale.set(scale * (0.81 + visualNoise(index, 38) * 0.32), scale, scale);
      dummy.position.set(
        p.x - Math.sin(yaw) * 0.075,
        y + 0.47 * (1 - height),
        p.z - Math.cos(yaw) * 0.075,
      );
      dummy.updateMatrix();
      for (let part = 0; part < meshes.length; part++) {
        meshes[part].setMatrixAt(i, dummy.matrix);
        const palette = parts[part].palette;
        meshes[part].setColorAt(
          i,
          new THREE.Color(palette[Math.floor(visualNoise(index, 43 + 17 * part) * palette.length)]),
        );
      }
    }
    // Bounding sphere is computed at full capacity and remains conservative
    // when a later graphics preset changes the number of visible instances.
    for (const mesh of meshes) {
      mesh.computeBoundingSphere();
      // Include raised arms in the per-sector culling bound.
      mesh.boundingSphere!.radius += 1.35;
      group.add(mesh);
    }
    batches.push({ meshes, total: sector.length, capacity: occupied.length, close });
  }

  let quality: StadiumQuality = "medium";
  const setQuality = (value: StadiumQuality) => {
    quality = value;
    motion.setQuality(value);
    const density = { low: 0.26, medium: 0.4, high: 0.58, ultra: 0.72 }[quality];
    for (const batch of batches) {
      const attendance = Math.min(
        batch.capacity,
        Math.floor(batch.total * density * (batch.close ? 1.25 : 1)),
      );
      for (const mesh of batch.meshes) mesh.count = attendance;
    }
  };
  return {
    seatedBatches: batches.map((batch) => batch.meshes),
    setQuality,
    setCrowdFrame: motion.setCrowdFrame,
    setView(camera: THREE.PerspectiveCamera) {
      for (const batch of batches) {
        const detail = visibleDetail(camera, batch.meshes[0].boundingSphere!.center, quality);
        for (let i = 0; i < batch.meshes.length; i++) {
          batch.meshes[i].geometry = detail ? parts[i].geometry : parts[i].lowGeometry;
        }
      }
    },
  };
}
