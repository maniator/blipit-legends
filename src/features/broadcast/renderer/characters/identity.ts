import type { CharacterSpec } from "@feat/broadcast/renderer/types";

import { fnv1a } from "@storage/hash";

/** How one person looks. Derived from their id alone, so it never changes between games. */
export interface Identity {
  /** Uniform scale relative to the 1.83 m reference athlete. */
  scale: number;
  /** Blend amounts for the shape targets in the model files. */
  shapes: Record<string, number>;
  skin: number;
  flush: number;
  hair: number;
  eyes: number;
  hairStyle: "hair_short" | "hair_full" | "none";
  /** 0 clean shaven … 1 heavy stubble; beards go beyond so their edges fade into skin. */
  stubble: number;
  beard: boolean;
  highSocks: boolean;
  sleeves: "bare" | "both";
  battingGloves: boolean;
  leather: number;
  bat: number;
}

/** Skin tone, its flushed tone, and how strongly each regional face shape contributes. */
const COMPLEXIONS = [
  { skin: 0xe3b596, flush: 0xc26a58, face: [0, 0, 1], hair: [0, 1, 2, 3, 4] },
  { skin: 0xd6a27f, flush: 0xb25f4c, face: [0, 0, 0.9], hair: [0, 1, 2, 3] },
  { skin: 0xc68e68, flush: 0xa15442, face: [0.15, 0.1, 0.6], hair: [0, 1, 2] },
  { skin: 0xd9ab82, flush: 0xb86a55, face: [0, 0.85, 0], hair: [0, 1] },
  { skin: 0xb27a55, flush: 0x8f4a3a, face: [0.35, 0.25, 0.2], hair: [0, 1] },
  { skin: 0x946042, flush: 0x743a2d, face: [0.6, 0, 0.1], hair: [0] },
  { skin: 0x6f4530, flush: 0x5a2f27, face: [0.9, 0, 0], hair: [0] },
  { skin: 0x523225, flush: 0x46251f, face: [1, 0, 0], hair: [0] },
] as const;
const HAIR = [0x221913, 0x2f2017, 0x4a3020, 0x7a5532, 0x8c4a26];
const EYES = [0x3b2314, 0x4a2f1b, 0x5d4a2c, 0x5f7488, 0x5c7055];
const LEATHER = [0x9a5a2c, 0x7a4021, 0xb27a43, 0x33241c, 0x5b2d1a];
const WOOD = [0xc79a63, 0xb98550, 0x3a2418, 0x1d1715, 0x8c4a2a];
const FEATURES = [
  "square",
  "long",
  "narrow",
  "nose_wide",
  "nose_long",
  "nose_hump",
  "cheekbones",
  "chin",
  "mouth_wide",
  "lips_full",
  "eyes_deep",
  "brow",
];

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
  const veteran = kind !== "player";
  const complexion = pick(COMPLEXIONS, of("complexion"));
  const [african, asian, caucasian] = complexion.face;
  const shapes: Record<string, number> = {
    ...build(id, kind === "umpire"),
    african,
    asian,
    caucasian,
    older: veteran ? 0.5 + 0.5 * of("age") : 0.45 * of("age") ** 2,
    full: 0.7 * of("full") ** 2,
  };
  // Each face gets a few clear features rather than a little of everything.
  for (const name of FEATURES) shapes[name] = of(name) > 0.55 ? 0.3 + 0.7 * of(`${name}-size`) : 0;

  const grooming = of("grooming");
  const hair = veteran && of("gray") > 0.4 ? 0x77736e : HAIR[pick(complexion.hair, of("hair"))];
  return {
    // Two rolls average toward 1.86 m; the extremes are 1.74 m and 1.99 m.
    scale: 0.951 + 0.137 * ((of("height") + of("height-2")) / 2),
    shapes,
    skin: complexion.skin,
    flush: complexion.flush,
    hair,
    eyes: pick(EYES, complexion.face[2] > 0.8 ? of("eyes") : of("eyes") * 0.5),
    hairStyle: of("style") < 0.12 ? "none" : of("style") < 0.68 ? "hair_short" : "hair_full",
    stubble: grooming > 0.72 ? 1.5 : grooming < 0.35 ? 0.12 : 0.35 + 0.65 * of("stubble"),
    beard: grooming > 0.72,
    highSocks: kind === "player" && of("socks") < 0.36,
    sleeves: kind === "player" && of("sleeves") < 0.3 ? "both" : "bare",
    battingGloves: of("batting-gloves") < 0.85,
    leather: pick(LEATHER, of("leather")),
    bat: pick(WOOD, of("bat")),
  };
};
