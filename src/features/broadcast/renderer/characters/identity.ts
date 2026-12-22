import type { CharacterSpec } from "@feat/broadcast/renderer/types";
import { Color } from "three";

import { fnv1a } from "@storage/hash";

import people from "./people.json";

/** How one person looks. Derived from their id alone, so it never changes between games. */
export interface Identity {
  /** Uniform scale relative to the 1.83 m reference athlete. */
  scale: number;
  /** Blend amounts for the shape targets in the model files. */
  shapes: Record<string, number>;
  /** Whose photo face they have: a name in `people.json`. */
  face: string;
  /** Multiplies the face and arms, for complexions the photos don't cover. */
  tint: number;
  /** Bare arms, matched to the face. */
  skin: number;
  highSocks: boolean;
  sleeves: "bare" | "both";
  battingGloves: boolean;
  leather: number;
  bat: number;
}

/** Everyone who can take the field: each photo as it is, and a few in deeper complexions. */
const PLAYERS: readonly (readonly [face: string, tint: number])[] = [
  ...people.filter((p) => !p.veteran).map((p) => [p.face, 1] as const),
  ["male-adult-12", 1.35],
  ["male-adult-12", 0.8],
  ["business-male-05", 0.62],
  ["construction-male-08", 0.5],
  ["male-adult-07", 0.72],
  ["male-adult-10", 0.8],
];
const VETERANS = people.filter((p) => p.veteran).map((p) => [p.face, 1] as const);

const toneOf = (face: string, tint: number): number => {
  const [r, g, b] = people.find((p) => p.face === face)!.tone;
  return new Color(r * tint, g * tint, b * tint).getHex();
};
const LEATHER = [0x9a5a2c, 0x7a4021, 0xb27a43, 0x33241c, 0x5b2d1a];
const WOOD = [0xc79a63, 0xb98550, 0x3a2418, 0x1d1715, 0x8c4a2a];
/** A repeatable 0–1 value for one trait of one person. Never touches the game PRNG. */
export const trait = (id: string, name: string): number => {
  // FNV barely mixes its last characters, so hash twice before using the top bits.
  const mixed = fnv1a(`${fnv1a(`${name}|${id}`)}#${name}`);
  return parseInt(mixed, 16) / 0x1_0000_0000;
};

const pick = <T>(list: readonly T[], value: number): T =>
  list[Math.min(list.length - 1, Math.floor(value * list.length))];

const build = (id: string, umpire: boolean): Record<string, number> => {
  const kind = trait(id, "build");
  const amount = 0.35 + 0.65 * trait(id, "build-amount");
  if (umpire) return { heavy: 0.35 + 0.5 * amount };
  if (kind < 0.3) return { lean: amount * 0.9 };
  if (kind < 0.62) return { power: amount };
  if (kind < 0.76) return { heavy: amount * 0.7 };
  return { power: amount * 0.3 };
};

export const createIdentity = (spec: Pick<CharacterSpec, "id" | "kind">): Identity => {
  const { id, kind } = spec;
  const of = (name: string) => trait(id, name);
  const [face, tint] = pick(kind === "player" ? PLAYERS : VETERANS, of("face"));
  return {
    // Two rolls average toward 1.86 m; the extremes are 1.74 m and 1.99 m.
    scale: 0.951 + 0.137 * ((of("height") + of("height-2")) / 2),
    shapes: build(id, kind === "umpire"),
    face,
    tint,
    skin: toneOf(face, tint),
    highSocks: kind === "player" && of("socks") < 0.36,
    sleeves: kind === "player" && of("sleeves") < 0.3 ? "both" : "bare",
    battingGloves: of("batting-gloves") < 0.85,
    leather: pick(LEATHER, of("leather")),
    bat: pick(WOOD, of("bat")),
  };
};
