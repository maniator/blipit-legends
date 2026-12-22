import {
  DataArrayTexture,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
} from "three";

import type { TimeOfDay } from "../types";

/**
 * Photographs from ambientCG and skies from Poly Haven (both CC0), prepared by the scripts in
 * `packages/scene3d/scripts/ballpark/photos/` and `skies/`.
 * Ground pictures hold light relative to their average, a quarter meaning average, so shaders
 * multiply a tuned colour by four times the picture.
 */
export interface Photos {
  grass: Texture;
  clay: Texture;
  concrete: Texture;
  /** One layer per kind of building, ground floor at the bottom. */
  facades: DataArrayTexture;
  /** The whole sky above the horizon, sun in the middle, or null to paint one. */
  sky: Texture | null;
  dispose(): void;
}

/** Bays across and floors up in each building picture, and where in its bay a window is centred. */
export const FACADES = [
  { bays: 6, floors: 6, centre: 0 },
  { bays: 6, floors: 6, centre: 0 },
  { bays: 6, floors: 6, centre: 0 },
  { bays: 14, floors: 8, centre: 0.5 },
] as const;

/** Exactly average, so a park whose pictures failed to load keeps its painted look. */
const AVERAGE = 137;

export const tiling = <T extends Texture>(texture: T, anisotropy: number): T => {
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
};

const plain = (): DataTexture =>
  new DataTexture(new Uint8Array([AVERAGE, AVERAGE, AVERAGE, 255]), 1, 1);

export const pixelsOf = (image: HTMLImageElement) => {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return null;
  pen.drawImage(image, 0, 0);
  const { data, width, height } = pen.getImageData(0, 0, image.width, image.height);
  return { data: new Uint8Array(data.buffer), width, height };
};

/** Pictures only add realism, so a missing one never stops the broadcast. */
export const loadPhotos = async (
  baseUrl: string,
  anisotropy: number,
  time: TimeOfDay,
): Promise<Photos> => {
  const root = `${baseUrl.replace(/\/$/, "")}/broadcast/ballpark/`;
  const loader = new TextureLoader();
  const load = (name: string): Promise<Texture | null> =>
    loader.loadAsync(`${root}${name}.webp`).catch(() => null);
  const [grass, clay, concrete, sheet, sky] = await Promise.all([
    ...["grass", "clay", "concrete", "facades"].map((name) => load(`photos/${name}`)),
    // Floodlights hide the night sky, so that one stays painted.
    time === "night" ? null : load(`skies/${time}`),
  ]);
  if (sky) {
    sky.colorSpace = SRGBColorSpace;
    sky.wrapS = RepeatWrapping;
    // Smaller copies would show as a line where the two ends of the picture meet.
    sky.generateMipmaps = false;
    sky.minFilter = LinearFilter;
  }
  const fronts = sheet && pixelsOf(sheet.image as HTMLImageElement);
  const kinds = FACADES.length;
  const facades =
    fronts && new DataArrayTexture(fronts.data, fronts.width, fronts.height / kinds, kinds);
  sheet?.dispose();
  const flat = new Uint8Array(FACADES.length * 4).fill(AVERAGE);
  const all = {
    grass: tiling(grass ?? plain(), anisotropy),
    clay: tiling(clay ?? plain(), anisotropy),
    concrete: tiling(concrete ?? plain(), anisotropy),
    facades: tiling(facades ?? new DataArrayTexture(flat, 1, 1, FACADES.length), anisotropy),
  };
  const dispose = (): void => [...Object.values(all), sky].forEach((t) => t?.dispose());
  return { ...all, sky: sky ?? null, dispose };
};
