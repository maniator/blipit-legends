import { DataArrayTexture, TextureLoader } from "three";

import { pixelsOf, tiling } from "../photos";

/** Plain mid-tone people, should the photographs fail to load. */
const PLAIN = [150, 116, 98, 255];

/**
 * One square per person: clothes on the left, head and loose hair on the right. The grey sheet goes
 * into alpha, because browsers damage the colour of see-through pixels.
 */
export const loadFaces = async (
  root: string,
  anisotropy: number,
  prefix = "",
): Promise<DataArrayTexture> => {
  const loader = new TextureLoader();
  const sheets = await Promise.all(
    ["faces", "cloth"].map((name) =>
      loader.loadAsync(`${root}${prefix}${name}.webp`).catch(() => null),
    ),
  );
  const [colour, grey] = sheets.map((sheet) => sheet && pixelsOf(sheet.image));
  sheets.forEach((sheet) => sheet?.dispose());
  // Extra people without their photographs are worse than none.
  if (!colour && prefix) throw new Error(`No pictures for ${prefix}faces`);
  if (!colour) return tiling(plainFaces(32), anisotropy);
  if (grey) for (let i = 3; i < colour.data.length; i += 4) colour.data[i] = grey.data[i - 1]!;
  const { width, height, data } = colour;
  return tiling(new DataArrayTexture(data, width, width, height / width), anisotropy);
};

export const plainFaces = (people: number): DataArrayTexture =>
  new DataArrayTexture(new Uint8Array(Array.from({ length: people }, () => PLAIN).flat()), 1, 1, people); // prettier-ignore
