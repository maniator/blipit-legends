import type { CharacterSpec } from "@feat/broadcast/renderer/types";
import { Color } from "three";

import type { Identity } from "./identity";

/**
 * Base and second color of a surface. `metal` is 0–1. `rough` is for surfaces without a texture;
 * the others keep theirs in it. `covers` marks cloth or leather over an arm or hand.
 */
export interface Paint {
  base: number;
  trim: number;
  metal?: number;
  rough?: number;
  covers?: boolean;
}

export interface Piece {
  part: string;
  /** Modeled for the left; the right side is a reflection. */
  mirrored?: boolean;
}

export interface Outfit {
  skin: Piece[];
  kit: Piece[];
  paints: Record<string, Paint>;
}

const HOME_WHITE = 0xdddcd6;
const ROAD_GRAY = 0x9ea2a7;
/** Team colors lighter than this would pass for the home whites on a sunny day. */
const TOO_PALE = 0.3;
const UMPIRE_SHIRT = 0x1c2230;
const UMPIRE_SLACKS = 0x5c6066;
const BLACK = 0x17181b;

const luminance = (hex: number) => {
  const c = new Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};

export const parseColor = (value: string, fallback: number): number =>
  /^#?[0-9a-f]{6}$/i.test(value) ? parseInt(value.replace("#", ""), 16) : fallback;

/** Chooses whichever candidate stands out most from the background. */
export const contrasting = (background: number, ...candidates: number[]): number => {
  const from = luminance(background);
  const distance = (c: number) => {
    const to = luminance(c);
    return (Math.max(from, to) + 0.05) / (Math.min(from, to) + 0.05);
  };
  return candidates.find((c) => distance(c) > 2.2) ?? (from > 0.35 ? BLACK : 0xf5f5f2);
};

const pair = (part: string): Piece[] => [{ part }, { part, mirrored: true }];

/** Which modeled parts a character wears. */
const pieces = (spec: CharacterSpec, identity: Identity) => {
  const gloveOnRight = spec.throws === "L";
  const covered = spec.glove !== "none";
  const skin: Piece[] = [{ part: "head" }, ...pair("arm")];
  // A glove hides the hand inside it.
  if (covered) skin.push({ part: "wrist", mirrored: gloveOnRight });
  if (!covered || gloveOnRight) skin.push({ part: "hand" });
  if (!covered || !gloveOnRight) skin.push({ part: "hand", mirrored: true });

  // Close-fitting knee pants keep shin guards from being swallowed by cloth.
  const highSocks = identity.highSocks || spec.catcherGear;
  const kit: Piece[] = [
    { part: "jersey" },
    { part: "collar" },
    { part: "undershirt" },
    ...pair("shoe"),
  ];
  kit.push({ part: highSocks ? "pants_high" : "pants" });
  if (highSocks) kit.push(...pair("sock"));
  if (spec.head === "mask") kit.push({ part: "catcher_helmet" }, { part: "mask" });
  // The ear flap faces the pitcher. A batter's side is given as the hand they throw with.
  else kit.push({ part: spec.head, mirrored: spec.head === "helmet" && spec.throws === "L" });
  if (covered) kit.push({ part: spec.glove === "mitt" ? "mitt" : "glove", mirrored: gloveOnRight });
  if (spec.catcherGear) kit.push({ part: "chest_protector" }, ...pair("shin_guard"));
  return { skin, kit };
};

export const createOutfit = (spec: CharacterSpec, identity: Identity): Outfit => {
  const umpire = spec.kind === "umpire" || !spec.look;
  const primary = umpire ? BLACK : parseColor(spec.look!.primary, 0x1f3a68);
  const secondary = umpire ? BLACK : parseColor(spec.look!.secondary, 0xb3202c);
  // Home wears white; the visitors wear their color over gray, so nobody has to look twice.
  const road = luminance(primary) < TOO_PALE ? primary : ROAD_GRAY;
  const cloth = umpire ? UMPIRE_SHIRT : spec.look!.home ? HOME_WHITE : road;
  const slacks = umpire ? UMPIRE_SLACKS : spec.look!.home ? HOME_WHITE : ROAD_GRAY;
  const accent = contrasting(primary, secondary, 0xf5f5f2);
  const trim = umpire ? UMPIRE_SHIRT : contrasting(cloth, primary, secondary, 0xf5f5f2);
  const piping = umpire ? slacks : contrasting(slacks, primary, secondary);
  const sleeve = identity.sleeves === "both" && !umpire;
  const gloves = spec.head === "helmet" && identity.battingGloves && !umpire;
  const bare: Paint = { base: identity.skin, trim: identity.skin };

  // Rawhide laces take on the color of the leather around them.
  const laces = new Color(identity.leather).lerp(new Color(0xc9a878), 0.3).getHex();

  return {
    ...pieces(spec, identity),
    paints: {
      arm: sleeve ? { base: primary, trim: primary, covers: true } : bare,
      hand: gloves ? { base: primary, trim: accent, covers: true } : bare,
      jersey: { base: cloth, trim },
      collar: { base: umpire ? cloth : trim, trim, rough: 0.9 },
      undershirt: { base: primary, trim: primary, rough: 0.9 },
      pants: { base: slacks, trim: piping },
      belt: { base: umpire ? BLACK : piping, trim: slacks },
      metal: { base: 0xb9bcc0, trim: 0xb9bcc0, metal: 0.9 },
      sock: { base: primary, trim: accent },
      shoe: { base: BLACK, trim: umpire ? 0x2a2b2e : 0xe8e8e8 },
      sole: { base: umpire ? BLACK : 0xc9cac8, trim: 0xc9cac8 },
      cap: { base: primary, trim: accent, rough: 0.92 },
      bill: { base: primary, trim: primary, rough: 0.92 },
      button: { base: primary, trim: primary, rough: 0.92 },
      glove: { base: identity.leather, trim: laces },
      lace: { base: identity.leather, trim: laces },
      helmet: { base: primary, trim: accent, rough: 0.3 },
      lining: { base: 0x1b1c1f, trim: 0x1b1c1f, rough: 0.95 },
      pad: { base: primary, trim: accent },
      cage: { base: 0x3a3c40, trim: 0x3a3c40, metal: 0.55 },
      guard: { base: primary, trim: accent, metal: 0 },
      wood: { base: identity.bat, trim: identity.bat < 0x500000 ? 0xd8c7a0 : 0x2b1a10 },
    },
  };
};
