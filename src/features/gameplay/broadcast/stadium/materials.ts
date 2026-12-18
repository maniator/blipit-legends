import * as THREE from "three";

import { loadTextureMap } from "../cache/loadAssets";

export type StadiumQuality = "low" | "medium" | "high" | "ultra";

type RGB = readonly [number, number, number];

interface SurfaceOptions {
  size: number;
  base: RGB;
  grain: number;
  bump: number;
}

// Stateless visual noise. No calls to the gameplay PRNG (including during loading).
export function visualNoise(x: number, y: number, salt = 0): number {
  let n = Math.imul(x + 11, 374761393) ^ Math.imul(y + 19, 668265263) ^ salt;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function texture(data: Uint8Array, size: number, color: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Tileable fine-scale color and relief: granular infield clay, cinder, turf and concrete.
function surface({ size, base, grain, bump }: SurfaceOptions) {
  const pixels = new Uint8Array(size * size * 4);
  const relief = new Uint8Array(pixels.length);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const broad =
        Math.sin((x / size) * Math.PI * 8 + Math.cos((y / size) * Math.PI * 6)) *
        Math.sin((y / size) * Math.PI * 4);
      const speckle = visualNoise(x, y);
      const variation = grain * (speckle - 0.5 + broad * 0.16);
      for (let channel = 0; channel < 3; channel++) {
        pixels[i + channel] = Math.max(0, Math.min(255, Math.round(base[channel] + variation)));
        relief[i + channel] = Math.round(255 * speckle);
      }
      pixels[i + 3] = 255;
      relief[i + 3] = 255;
    }
  }
  return new THREE.MeshStandardMaterial({
    map: texture(pixels, size, true),
    bumpMap: texture(relief, size, false),
    bumpScale: bump,
    roughness: 0.93,
  });
}

async function loadPhotographicSurface(
  loader: THREE.TextureLoader,
  name: string,
  signal?: AbortSignal,
) {
  const results = await Promise.allSettled(
    ["color", "normal", "roughness"].map((kind) =>
      loadTextureMap(
        loader,
        `${import.meta.env.BASE_URL}broadcast/stadium/v1/${name}-${kind}.webp`,
        signal,
      ),
    ),
  );
  const loaded = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  if (signal?.aborted || loaded.length !== 3) {
    loaded.forEach((tex) => tex.dispose());
    throw new Error(`Cannot load stadium ${name} surface maps`);
  }
  loaded.forEach((tex) => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
  });
  loaded[0].colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: loaded[0],
    normalMap: loaded[1],
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughnessMap: loaded[2],
    // Dry turf and clay scatter grazing light. Scale their relief maps so
    // the low evening sun doesn't turn foul ground into a mirror.
    roughness: name === "grass" ? 1.68 : 1.3,
  });
}

export async function createMaterials(quality: StadiumQuality, signal?: AbortSignal) {
  const size = quality === "low" ? 128 : quality === "medium" ? 256 : 512;
  const loader = new THREE.TextureLoader();
  const surfaces = await Promise.allSettled([
    loadPhotographicSurface(loader, "grass", signal),
    loadPhotographicSurface(loader, "dirt", signal),
  ]);
  if (signal?.aborted || surfaces[0].status !== "fulfilled" || surfaces[1].status !== "fulfilled") {
    surfaces.forEach((surface) => {
      if (surface.status === "fulfilled") disposeMaterials([surface.value]);
    });
    signal?.throwIfAborted();
    throw new Error("Required photographic stadium surfaces could not be loaded");
  }
  const turf = surfaces[0].value;
  const clay = surfaces[1].value;
  turf.vertexColors = true;
  clay.color.set(0xcda38c);
  return {
    turf,
    clay,
    track: surface({ size, base: [119, 73, 51], grain: 55, bump: 0.05 }),
    concrete: surface({ size: 128, base: [141, 147, 144], grain: 20, bump: 0.08 }),
    wall: new THREE.MeshStandardMaterial({ color: 0x153d36, roughness: 0.84 }),
    wallSeam: new THREE.MeshStandardMaterial({ color: 0x25483d, roughness: 0.8 }),
    rail: new THREE.MeshStandardMaterial({ color: 0x495e60, metalness: 0.52, roughness: 0.48 }),
    chalk: new THREE.MeshStandardMaterial({ color: 0xf4eee2, roughness: 0.98 }),
    seat: new THREE.MeshStandardMaterial({ color: 0x245a54, roughness: 0.78 }),
    canopy: new THREE.MeshStandardMaterial({ color: 0x28413f, metalness: 0.22, roughness: 0.65 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x172325, roughness: 1 }),
    yellow: new THREE.MeshStandardMaterial({ color: 0xe2b82f, roughness: 0.7 }),
  };
}

export type StadiumMaterials = Awaited<ReturnType<typeof createMaterials>>;

export function disposeMaterials(materials: Iterable<THREE.Material>): void {
  const textures = new Set<THREE.Texture>();
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value instanceof THREE.Texture) textures.add(value);
    }
    material.dispose();
  }
  for (const tex of textures) tex.dispose();
}
