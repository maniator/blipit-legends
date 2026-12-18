import { fnv1a } from "@storage/hash";

export interface VisualAppearance {
  skin: number;
  height: number;
  width: number;
  depth: number;
  hair: number;
  iris: number;
  nose: number;
  jaw: number;
  blinkPhase: number;
}

export function appearanceForId(id: string): VisualAppearance {
  // Completely independent of the authoritative game PRNG.
  const hash = Number.parseInt(fnv1a(id), 16);
  const unit = (offset: number) => ((hash >>> offset) & 255) / 255;
  return {
    skin: hash % 3,
    height: 0.98 + unit(3) * 0.13,
    width: 0.93 + unit(9) * 0.19,
    depth: 0.93 + unit(15) * 0.17,
    hair: (hash >>> 27) % 4,
    iris: (hash >>> 2) & 3,
    nose: unit(8) * 0.8,
    jaw: unit(16) * 0.8,
    blinkPhase: 0.12 + unit(22) * 0.76,
  };
}
