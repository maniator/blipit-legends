/** Square logos, given as SVG, painted side by side on one picture for a texture. */

/**
 * Gives see-through pixels the average color of the drawing's edge. They are black otherwise, and
 * from far away that would darken the edge.
 */
export const bleedEdges = ({ data, width, height }: ImageData, tiles: number): void => {
  const tile = width / tiles;
  for (let left = 0; left < width; left += tile) {
    const sum = [0, 0, 0];
    let edge = 0;
    const empty: number[] = [];
    for (let y = 0; y < height; y++)
      for (let x = left; x < left + tile; x++) {
        const i = (y * width + x) * 4;
        if (data[i + 3] === 0) empty.push(i);
        else if (data[i + 3] < 255) {
          edge++;
          for (let k = 0; k < 3; k++) sum[k] += data[i + k];
        }
      }
    if (edge) for (const i of empty) for (let k = 0; k < 3; k++) data[i + k] = sum[k] / edge;
  }
};

const pictureOf = async (svg: string, pixels: number): Promise<HTMLImageElement> => {
  const picture = new Image();
  // Some browsers only draw an SVG that says how large it is.
  const sized = svg.replace("<svg ", `<svg width="${pixels}" height="${pixels}" `);
  picture.src = `data:image/svg+xml,${encodeURIComponent(sized)}`;
  await picture.decode();
  return picture;
};

/** Null where the browser can't paint. A logo that is missing leaves its place empty. */
export const paintRow = async (
  logos: readonly (string | undefined)[],
  height: number,
): Promise<ImageData | null> => {
  const canvas = document.createElement("canvas");
  canvas.width = height * logos.length;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  // Some private browsers hand out made-up pixels, which would be a patch of noise.
  if (context.getImageData(0, 0, canvas.width, height).data.some(Boolean)) return null;
  for (const [i, svg] of logos.entries())
    if (svg) context.drawImage(await pictureOf(svg, height), i * height, 0, height, height);
  const pixels = context.getImageData(0, 0, canvas.width, height);
  bleedEdges(pixels, logos.length);
  return pixels;
};
