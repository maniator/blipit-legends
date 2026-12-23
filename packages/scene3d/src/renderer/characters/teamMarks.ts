import { type IUniform, SRGBColorSpace, Texture, Vector3 } from "three";

import type { DrawLogos, QualityLevel, TeamDrawings, TeamLook } from "../types";
import { CHEST_LOGOS } from "./decals";
import { TEAM_TILES } from "./leagueMark";

/** One team's logos, which everybody on the team shares. */
export interface TeamMark {
  map: IUniform<Texture>;
  /** For the mascot, the cap letter and the chest logo: 1 once it is drawn, 0 while it isn't worn. */
  shown: IUniform<Vector3>;
  /** Center and size of the chest logo; see CHEST_LOGOS. */
  chest: IUniform<Vector3>;
}

const TILES = Object.keys(TEAM_TILES).length;
/** Height in pixels of the texture, a row of square drawings. */
const HEIGHT: Record<QualityLevel, number> = { low: 128, medium: 256, high: 512, ultra: 512 };

/** Two teams on the field, and a few to spare. */
const MOST_KEPT = 6;

/**
 * Gives see-through pixels the average color of the drawing's edge. They are black otherwise, and
 * from far away that would darken the edge.
 */
export const bleedEdges = ({ data, width, height }: ImageData): void => {
  const tile = width / TILES;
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

const paint = async (drawings: TeamDrawings, height: number): Promise<ImageData | null> => {
  const canvas = document.createElement("canvas");
  canvas.width = height * TILES;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  // Some private browsers hand out made-up pixels, which would be a patch of noise.
  if (context.getImageData(0, 0, canvas.width, height).data.some(Boolean)) return null;
  const { mascot, letter, chest } = drawings;
  for (const [name, svg] of Object.entries({ mascot, letter, chest: chest?.picture })) {
    if (!svg) continue;
    const picture = await pictureOf(svg, height);
    context.drawImage(
      picture,
      TEAM_TILES[name as keyof typeof TEAM_TILES][0] * canvas.width,
      0,
      height,
      height,
    );
  }
  const pixels = context.getImageData(0, 0, canvas.width, height);
  bleedEdges(pixels);
  return pixels;
};

/**
 * The logos of the teams on the field. Until these are drawn, caps have a plain letter and jerseys
 * the abbreviation.
 */
export class TeamMarks {
  private readonly known = new Map<string, TeamMark>();
  private open = true;

  constructor(
    private readonly options: {
      quality: QualityLevel;
      drawLogos?: DrawLogos;
      /** Called when a team's logos appear. */
      onLogo?: () => void;
    },
  ) {}

  /** Null for umpires, and for teams that aren't saved any more. */
  of(look: TeamLook | null): TeamMark | null {
    const { drawLogos } = this.options;
    if (!look?.logo || !drawLogos || typeof document === "undefined") return null;
    const key = JSON.stringify([look.logo, look.primary, look.secondary, look.home]);
    let mark = this.known.get(key);
    if (!mark) {
      mark = {
        map: { value: new Texture() },
        shown: { value: new Vector3() },
        chest: { value: new Vector3() },
      };
      this.known.set(key, mark);
      this.forgetOldest();
      void this.draw(drawLogos(look), mark, key);
    }
    return mark;
  }

  /** The team editor asks for a new logo with every color someone tries. */
  private forgetOldest(): void {
    if (this.known.size <= MOST_KEPT) return;
    const [oldest] = this.known.keys();
    this.known.get(oldest)!.map.value.dispose();
    this.known.delete(oldest);
  }

  private async draw(
    drawn: ReturnType<DrawLogos>,
    { map, shown, chest }: TeamMark,
    key: string,
  ): Promise<void> {
    try {
      const drawings = await drawn;
      const pixels = drawings && (await paint(drawings, HEIGHT[this.options.quality]));
      if (!drawings || !pixels || !this.open) return;
      const texture = map.value;
      texture.image = pixels;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      if (drawings.chest) chest.value.fromArray(CHEST_LOGOS[drawings.chest.size]);
      shown.value.set(+!!drawings.mascot, +!!drawings.letter, +!!drawings.chest);
      this.options.onLogo?.();
    } catch (error) {
      console.warn("[broadcast] Could not draw a team's logo:", error);
      // Whoever comes in next tries again.
      this.known.delete(key);
    }
  }

  dispose(): void {
    this.open = false;
    for (const { map } of this.known.values()) map.value.dispose();
    this.known.clear();
  }
}
