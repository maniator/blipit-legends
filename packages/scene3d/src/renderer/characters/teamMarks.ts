import { type IUniform, SRGBColorSpace, Texture, Vector3 } from "three";

import { paintRow } from "../logoRow";
import type { DrawLogos, QualityLevel, TeamDrawings, TeamLook } from "../types";
import { CHEST_LOGOS } from "./decals";

/** One team's logos, which everybody on the team shares. */
export interface TeamMark {
  map: IUniform<Texture>;
  /** For the mascot, the cap letter and the chest logo: 1 once it is drawn, 0 while it isn't worn. */
  shown: IUniform<Vector3>;
  /** Center and size of the chest logo; see CHEST_LOGOS. */
  chest: IUniform<Vector3>;
}

/** Height in pixels of the texture, a row of square drawings. */
const HEIGHT: Record<QualityLevel, number> = { low: 128, medium: 256, high: 512, ultra: 512 };

/** Two teams on the field, and a few to spare. */
const MOST_KEPT = 6;

/** In the order of TEAM_TILES in leagueMark.ts. */
const paint = ({ mascot, letter, chest }: TeamDrawings, height: number) =>
  paintRow([mascot, letter, chest?.picture], height);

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
