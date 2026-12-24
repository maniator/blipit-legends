import { drawKit, type KitShade } from "@blipit/league";
import { Color } from "three";

import type { Physique } from "../../motion/physique";
import type { CharacterSpec } from "../types";
import { Casting, type Look } from "./casting";
import people from "./people.json";

/** How one person looks. The same all game: it is saved, or comes from their id, body and team. */
export interface Identity extends Omit<Look, "kit"> {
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
  battingGloveShade: KitShade;
  shoeShade: KitShade;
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
const hexOf = (color: string): number => parseInt(color.slice(1), 16);

/** The bat somebody without a saved one brings to the plate, and leaves on the grass. */
export const batColorOf = (id: string): number => hexOf(drawKit(id).batColor);

const AVERAGE: Physique = { height: 1, heavy: 0, lean: 0, power: 0.12 };

export const createIdentity = (
  spec: Pick<CharacterSpec, "id" | "kind" | "physique">,
  look: Look = new Casting().lookOf(spec),
): Identity => {
  const { id, kind, physique = AVERAGE } = spec;
  const { height, ...shapes } = physique;
  const { face, tint, beard, kit = drawKit(id) } = look;
  return {
    scale: height,
    shapes,
    face,
    tint,
    beard: people.find((person) => person.face === face)?.bearded ? [0, 0, 0] : beard,
    skin: toneOf(face, tint),
    hair: hairOf(face),
    highSocks: kind === "player" && kit.highSocks,
    sleeves: kind === "player" && kit.longSleeves ? "both" : "bare",
    battingGloves: kit.battingGloves,
    battingGloveShade: kit.battingGloveShade,
    shoeShade: kit.shoeShade,
    leather: hexOf(kit.gloveColor),
    bat: hexOf(kit.batColor),
  };
};
