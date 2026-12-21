import type { QualityLevel } from "@feat/broadcast/renderer/types";
import type { Mesh } from "three";
import { NoColorSpace, type Texture, TextureLoader } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type Level = "near" | "mid" | "far";

/** One modeled piece at one level of detail, unpacked to plain arrays in metres. */
export interface PartGeometry {
  count: number;
  position: Float32Array;
  normal: Float32Array;
  uv: Float32Array;
  skinIndex: Uint8Array;
  skinWeight: Float32Array;
  zone: Uint8Array;
  index: Uint16Array;
  /** Offsets at full strength, by shape name. */
  shapes: ReadonlyMap<string, Float32Array>;
}

export type PartSet = ReadonlyMap<string, PartGeometry>;

export interface CharacterTextures {
  kitNormal: Texture;
  kitMask: Texture;
  skinNormal: Texture;
  skinMask: Texture;
}

export interface CharacterAssets {
  levels: ReadonlyMap<Level, PartSet>;
  textures: CharacterTextures;
}

/** Phones on the low preset never fetch the close-up models. */
export const LEVELS_BY_QUALITY: Record<QualityLevel, readonly Level[]> = {
  low: ["mid", "far"],
  medium: ["near", "mid", "far"],
  high: ["near", "mid", "far"],
  ultra: ["near", "mid", "far"],
};

interface Readable {
  count: number;
  itemSize: number;
  getComponent(index: number, component: number): number;
}

const unpack = (attribute: Readable, scale = 1): Float32Array => {
  const { count, itemSize } = attribute;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < itemSize; k++) {
      out[i * itemSize + k] = attribute.getComponent(i, k) * scale;
    }
  }
  return out;
};

export const readPart = (mesh: Mesh): PartGeometry => {
  const { attributes, morphAttributes, index } = mesh.geometry;
  // Coordinates are stored as signed 16-bit fractions; the node scale restores metres.
  const scale = mesh.scale.x;
  const shapes = new Map<string, Float32Array>();
  const names = Object.entries(mesh.morphTargetDictionary ?? {});
  for (const [name, i] of names) {
    shapes.set(name, unpack(morphAttributes.position![i] as unknown as Readable, scale));
  }
  return {
    count: attributes.position.count,
    position: unpack(attributes.position, scale),
    normal: unpack(attributes.normal),
    uv: unpack(attributes.uv),
    skinIndex: Uint8Array.from(unpack(attributes.skinIndex)),
    skinWeight: unpack(attributes.skinWeight),
    zone: Uint8Array.from(unpack(attributes._zone)),
    index: Uint16Array.from(index!.array),
    shapes,
  };
};

const fetchBytes = async (url: string, signal?: AbortSignal): Promise<ArrayBuffer> => {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  return response.arrayBuffer();
};

const loadLevel = async (url: string, signal?: AbortSignal): Promise<PartSet> => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.parseAsync(await fetchBytes(url, signal), "");
  const parts = new Map<string, PartGeometry>();
  gltf.scene.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    parts.set(mesh.name, readPart(mesh));
    mesh.geometry.dispose();
  });
  return parts;
};

const loadTexture = async (url: string): Promise<Texture> => {
  const texture = await new TextureLoader().loadAsync(url);
  texture.colorSpace = NoColorSpace;
  texture.anisotropy = 4;
  return texture;
};

export const loadCharacterAssets = async (options: {
  quality: QualityLevel;
  baseUrl: string;
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<CharacterAssets> => {
  const { quality, baseUrl, onProgress, signal } = options;
  const root = `${baseUrl.replace(/\/$/, "")}/broadcast/characters`;
  const levels = LEVELS_BY_QUALITY[quality];
  const total = levels.length + 4;
  let done = 0;
  const track = async <T>(work: Promise<T>): Promise<T> => {
    const result = await work;
    signal?.throwIfAborted();
    onProgress?.(++done / total);
    return result;
  };
  const texture = (name: string) => track(loadTexture(`${root}/${name}.webp`));

  const loadedTextures: Promise<Texture>[] = [
    texture("kit-normal"),
    texture("kit-mask"),
    texture("skin-normal"),
    texture("skin-mask"),
  ];
  try {
    const [sets, [kitNormal, kitMask, skinNormal, skinMask]] = await Promise.all([
      Promise.all(levels.map((l) => track(loadLevel(`${root}/athlete-${l}.glb`, signal)))),
      Promise.all(loadedTextures),
    ]);
    return {
      levels: new Map(levels.map((level, i) => [level, sets[i]])),
      textures: { kitNormal, kitMask, skinNormal, skinMask },
    };
  } catch (error) {
    // A failed or abandoned load must not strand the textures that did arrive.
    void Promise.allSettled(loadedTextures).then((results) =>
      results.forEach((r) => r.status === "fulfilled" && r.value.dispose()),
    );
    throw error;
  }
};
