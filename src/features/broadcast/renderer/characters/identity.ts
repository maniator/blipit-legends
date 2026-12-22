import type { CharacterSpec } from "@feat/broadcast/renderer/types";
import type { Physique } from "@feat/broadcast/timeline/physique";
import { Color } from "three";

import { Casting, type Look } from "./casting";
import people from "./people.json";
import { trait } from "./traits";

/** How one person looks. The same all game: it comes from their id, their body and their team. */
export interface Identity extends Look {
  /** Uniform scale relative to the 1.83 m reference athlete. */
  scale: number;
  /** Blend amounts for the shape targets in the model files. */
  shapes: Record<string, number>;
  /** Bare arms, matched to the face. */
  skin: number;
  /** Beard, close to the hair on his head. */
  hair: number;
  highSocks: boolean;
  sleeves: "bare" | "both";
  battingGloves: boolean;
  leather: number;
  bat: number;
}

const toneOf = (face: string, tint: number): number => {
  const [r, g, b] = people.find((p) => p.face === face)!.tone;
  return new Color(r * tint, g * tint, b * tint).getHex();
};
const hairOf = (face: string): number => {
  const [r, g, b] = people.find((p) => p.face === face)!.hair;
  return new Color(r, g, b).multiplyScalar(0.8).getHex();
};
const LEATHER = [0x9a5a2c, 0x7a4021, 0xb27a43, 0x33241c, 0x5b2d1a];
const WOOD = [0xc79a63, 0xb98550, 0x3a2418, 0x1d1715, 0x8c4a2a];

const pick = <T>(list: readonly T[], value: number): T =>
  list[Math.min(list.length - 1, Math.floor(value * list.length))];

/** The bat somebody brings to the plate, and leaves on the grass. */
export const batColorOf = (id: string): number => pick(WOOD, trait(id, "bat"));

const AVERAGE: Physique = { height: 1, heavy: 0, lean: 0, power: 0.12 };

export const createIdentity = (
  spec: Pick<CharacterSpec, "id" | "kind" | "physique">,
  look: Look = new Casting().lookOf(spec),
): Identity => {
  const { id, kind, physique = AVERAGE } = spec;
  const { height, ...shapes } = physique;
  const of = (name: string) => trait(id, name);
  const { face, tint } = look;
  return {
    scale: height,
    shapes,
    ...look,
    skin: toneOf(face, tint),
    hair: hairOf(face),
    highSocks: kind === "player" && of("socks") < 0.36,
    sleeves: kind === "player" && of("sleeves") < 0.3 ? "both" : "bare",
    battingGloves: of("batting-gloves") < 0.85,
    leather: pick(LEATHER, of("leather")),
    bat: batColorOf(id),
  };
};
