import type { QualityLevel } from "@feat/broadcast/renderer/types";
import { appLog } from "@shared/utils/logger";
import type { Mesh } from "three";
import { NoColorSpace, SRGBColorSpace, type Texture, TextureLoader } from "three";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { easeHips } from "./hips";
import people from "./people.json";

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
  cloth: Texture;
  clothNormal: Texture;
  arm: Texture;
  armNormal: Texture;
  beards: Texture;
  leagueMark: Texture;
}

/** One photographed person: a head at every level, and its textures. */
export interface Face {
  heads: ReadonlyMap<Level, PartGeometry>;
  color: Texture;
  normal: Texture;
}

export interface CharacterAssets {
  levels: ReadonlyMap<Level, PartSet>;
  /** Those that have arrived. */
  faces: ReadonlyMap<string, Face>;
  /** Fetches more faces, one after another so that they never hold up the game. */
  fetchFaces(names: readonly string[]): Promise<void>;
  textures: CharacterTextures;
}

const LEVELS: readonly Level[] = ["near", "mid", "far"];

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
    parts.set(mesh.name, easeHips(mesh.name, readPart(mesh)));
    mesh.geometry.dispose();
  });
  return parts;
};

/** Twenty-odd full-size faces would fill a phone's graphics memory; half the size takes a quarter. */
const halve = (texture: Texture): void => {
  const image = texture.image as HTMLImageElement;
  const canvas = document.createElement("canvas");
  canvas.width = image.width / 2;
  canvas.height = image.height / 2;
  const context = canvas.getContext("2d");
  if (!context) return;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  texture.image = canvas;
};

const loadTexture = async (url: string, photo = false, small = false): Promise<Texture> => {
  const texture = await new TextureLoader().loadAsync(url);
  if (small) halve(texture);
  texture.colorSpace = photo ? SRGBColorSpace : NoColorSpace;
  texture.anisotropy = photo ? 8 : 4;
  return texture;
};

const TEXTURES: Record<keyof CharacterTextures, string> = {
  kitNormal: "kit-normal",
  kitMask: "kit-mask",
  cloth: "cloth",
  clothNormal: "cloth-normal",
  arm: "arm",
  beards: "beards",
  armNormal: "arm-normal",
  leagueMark: "league-mark",
};
/** Those that hold colors; the others hold measurements. */
const COLORED: ReadonlySet<string> = new Set(["leagueMark"]);
/** Clothes and hats, and the shoes, gloves and protective gear, come from separate builds. */
const MODELS = ["people", "equipment"];

const disposeArrived = (results: readonly PromiseSettledResult<Texture>[]): void =>
  results.forEach((r) => r.status === "fulfilled" && r.value.dispose());

export const disposeAssets = ({ textures, faces }: CharacterAssets): void => {
  Object.values(textures).forEach((texture) => texture.dispose());
  for (const { color, normal } of faces.values()) {
    color.dispose();
    normal.dispose();
  }
};

export const loadCharacterAssets = async (options: {
  quality: QualityLevel;
  baseUrl: string;
  /** Faces to have ready; all of them when left out. */
  faces?: readonly string[];
  onProgress?: (fraction: number) => void;
  signal?: AbortSignal;
}): Promise<CharacterAssets> => {
  const { quality, baseUrl, onProgress, signal } = options;
  const first = [...new Set(options.faces ?? people.map(({ face }) => face))];
  const root = `${baseUrl.replace(/\/$/, "")}/broadcast/characters`;
  const names = Object.keys(TEXTURES) as (keyof CharacterTextures)[];
  const total = LEVELS.length * MODELS.length + names.length + first.length * 3;
  let done = 0;
  let opening = true;
  const track = async <T>(work: Promise<T>): Promise<T> => {
    const result = await work;
    signal?.throwIfAborted();
    // Faces that come later are nobody's progress: a report would bring the loading screen back.
    if (opening) onProgress?.(++done / total);
    return result;
  };
  const loading: Promise<Texture>[] = [];
  const faces = new Map<string, Face>();
  const small = quality === "low" || quality === "medium";
  const texture = (name: string, photo = false) => {
    const face = name.startsWith("faces/");
    const work = track(
      loadTexture(`${root}/${name}.webp`, photo, small && (face || name.startsWith("cloth"))),
    );
    loading.push(work);
    return work;
  };
  const model = (name: string) => track(loadLevel(`${root}/${name}.glb`, signal));

  const loadFace = async (name: string): Promise<void> => {
    const maps = [texture(`faces/${name}`, true), texture(`faces/${name}-normal`)];
    try {
      const [parts, color, normal] = await Promise.all([model(`faces/${name}`), ...maps] as const);
      faces.set(name, { heads: parts as ReadonlyMap<Level, PartGeometry>, color, normal });
    } catch (error) {
      void Promise.allSettled(maps).then(disposeArrived);
      throw error;
    }
  };
  /** On their way, so that nobody's face is fetched twice. */
  const underWay = new Map<string, Promise<void>>();
  const faceNamed = (name: string): Promise<void> => {
    if (faces.has(name)) return Promise.resolve();
    let work = underWay.get(name);
    if (!work) {
      work = loadFace(name).finally(() => underWay.delete(name));
      underWay.set(name, work);
    }
    return work;
  };
  const missed = (name: string) => (error: unknown) => {
    signal?.throwIfAborted();
    appLog.warn(`[broadcast] the face ${name} did not load:`, error);
  };
  /** One that fails must not keep the others away. */
  const fetchFaces = async (names: readonly string[]): Promise<void> => {
    for (const name of names) await faceNamed(name).catch(missed(name));
  };
  const loadParts = async (level: Level): Promise<[Level, PartSet]> => {
    const sets = await Promise.all(MODELS.map((name) => model(`${name}-${level}`)));
    return [level, new Map(sets.flatMap((set) => [...set]))];
  };

  try {
    const [sets, maps] = await Promise.all([
      Promise.all(LEVELS.map(loadParts)),
      Promise.all(names.map((name) => texture(TEXTURES[name], COLORED.has(name)))),
      Promise.all(first.map((name) => faceNamed(name).catch(missed(name)))),
    ]);
    if (!faces.size) throw new Error("No faces could be loaded");
    opening = false;
    onProgress?.(1);
    return {
      levels: new Map(sets),
      faces,
      fetchFaces,
      textures: Object.fromEntries(names.map((name, i) => [name, maps[i]])) as Record<
        keyof CharacterTextures,
        Texture
      >,
    };
  } catch (error) {
    // A failed or abandoned load must not strand the textures that did arrive.
    void Promise.allSettled(loading).then(disposeArrived);
    throw error;
  }
};
