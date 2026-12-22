import type { QualityLevel, TeamLook } from "@feat/broadcast/renderer/types";
import { logoTeamOf } from "@feat/teamLogos/logoTeam";
import { appLog } from "@shared/utils/logger";
import { type IUniform, SRGBColorSpace, Texture } from "three";

import { TEAM_TILES } from "./leagueMark";

/** One team's logos, which everybody on the team shares. */
export interface TeamMark {
  map: IUniform<Texture>;
  /** 1 once they are drawn. */
  shown: IUniform<number>;
}

/** Height in pixels of the texture, which is twice as wide. */
const HEIGHT: Record<QualityLevel, number> = { low: 128, medium: 256, high: 512, ultra: 512 };

/** Two teams on the field, and a few to spare. */
const MOST_KEPT = 6;

/**
 * Gives see-through pixels the average color of the drawing's edge. They are black otherwise, and
 * from far away that would darken the edge.
 */
export const bleedEdges = ({ data, width, height }: ImageData): void => {
  const half = width / 2;
  for (const left of [0, half]) {
    const sum = [0, 0, 0];
    let edge = 0;
    const empty: number[] = [];
    for (let y = 0; y < height; y++)
      for (let x = left; x < left + half; x++) {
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

const paint = async (look: TeamLook, height: number): Promise<ImageData | null> => {
  const { drawCapLetter, drawMascot } = await import("@feat/teamLogos/art");
  // In the colors on the field, which can differ from the team's own when two teams look alike.
  const { primary, secondary } = look;
  const team = logoTeamOf({ ...look.logo!, colors: { primary, secondary } });
  const canvas = document.createElement("canvas");
  canvas.width = height * 2;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  // Some private browsers hand out made-up pixels, which would be a patch of noise.
  if (context.getImageData(0, 0, canvas.width, height).data.some(Boolean)) return null;
  const drawings = { mascot: drawMascot(team, "full"), letter: drawCapLetter(team) };
  for (const name of ["mascot", "letter"] as const) {
    const picture = await pictureOf(drawings[name], height);
    context.drawImage(picture, TEAM_TILES[name][0] * canvas.width, 0, height, height);
  }
  const pixels = context.getImageData(0, 0, canvas.width, height);
  bleedEdges(pixels);
  return pixels;
};

/** The logos of the teams on the field. Caps have a plain letter until these are drawn. */
export class TeamMarks {
  private readonly known = new Map<string, TeamMark>();
  private open = true;

  constructor(
    private readonly quality: QualityLevel,
    private readonly onDrawn?: () => void,
  ) {}

  /** Null for umpires, and for teams that aren't saved any more. */
  of(look: TeamLook | null): TeamMark | null {
    if (!look?.logo || typeof document === "undefined") return null;
    const { id, name, city, logo } = look.logo;
    const key = JSON.stringify([id, name, city, logo?.mascot, look.primary, look.secondary]);
    let mark = this.known.get(key);
    if (!mark) {
      mark = { map: { value: new Texture() }, shown: { value: 0 } };
      this.known.set(key, mark);
      this.forgetOldest();
      void this.draw(look, mark, key);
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

  private async draw(look: TeamLook, { map, shown }: TeamMark, key: string): Promise<void> {
    try {
      const pixels = await paint(look, HEIGHT[this.quality]);
      if (!pixels || !this.open) return;
      const texture = map.value;
      texture.image = pixels;
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      shown.value = 1;
      this.onDrawn?.();
    } catch (error) {
      appLog.warn("[broadcast] Could not draw a team's logo:", error);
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
