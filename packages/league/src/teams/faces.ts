import { fnv1a } from "../base";

/** A repeatable 0–1 value for one trait of one person. Never touches a game's dice. */
export const trait = (id: string, name: string): number => {
  // FNV barely mixes its last characters, so hash twice before using the top bits.
  const mixed = fnv1a(`${fnv1a(`${name}|${id}`)}#${name}`);
  return parseInt(mixed, 16) / 0x1_0000_0000;
};

/** A face that players can have. */
export interface PlayerFace {
  /** Name of the model in the 3D package. Saved with players, so never rename or reuse one. */
  face: string;
  /** Has a beard of his own, so none is ever added. */
  bearded?: boolean;
  /** Deeper and lighter complexions that it carries well. */
  tints?: readonly number[];
  /** Another face that is the same man with other hair or beard. */
  double?: string;
}

/**
 * The faces from before more were added. Whoever has no saved look was drawn from these, and must
 * still be: never add to them, take one out or change their order.
 */
export const FIRST_FACES: readonly PlayerFace[] = [
  { face: "sports-male-01", bearded: true },
  { face: "sports-male-02" },
  { face: "sports-male-04" },
  { face: "business-male-02" },
  { face: "business-male-03" },
  {
    face: "business-male-05",
    bearded: true,
    tints: [1, 0.62],
    double: "construction-male-08",
  },
  { face: "business-male-06" },
  {
    face: "construction-male-08",
    bearded: true,
    tints: [1, 0.55],
    double: "business-male-05",
  },
  { face: "male-adult-01" },
  { face: "male-adult-07", tints: [1, 0.72] },
  { face: "male-adult-08" },
  { face: "male-adult-10", tints: [1, 0.8] },
  { face: "male-adult-11" },
  { face: "male-adult-12", tints: [1, 1.35, 0.8] },
  { face: "male-adult-16" },
  { face: "male-adult-20" },
  { face: "medical-male-02" },
  { face: "police-male-07", bearded: true },
  { face: "police-male-01", bearded: true, tints: [1, 0.7] },
  { face: "military-male-06", tints: [1, 1.4] },
];

/** Every face a player can have. New ones go at the end. */
export const PLAYER_FACES: readonly PlayerFace[] = [
  ...FIRST_FACES,
  { face: "business-male-01" },
  { face: "business-male-04" },
  { face: "male-adult-02" },
  { face: "male-adult-04", bearded: true, tints: [1, 0.7] },
  { face: "male-adult-09" },
  { face: "male-adult-15", bearded: true },
  { face: "military-male-04", tints: [1, 0.7] },
  { face: "military-male-05" },
  { face: "pilot-male-02", bearded: true },
  { face: "pilot-male-03" },
  { face: "police-male-06" },
  { face: "sports-male-03", tints: [1, 0.65] },
];

/** How much of each kind of beard somebody wears, from 0 to 1. */
export interface Beard {
  goatee: number;
  full: number;
  scruff: number;
}

/** Whose photo face someone has, and what makes it their own. */
export interface FaceLook {
  /** A name in `PLAYER_FACES`. */
  face: string;
  /** Multiplies the color of the skin, for complexions the photos don't cover. */
  tint: number;
  beard: Beard;
}

/** The least used face, and among those the one this person is drawn to most. */
export const chooseFace = (
  person: string,
  faces: readonly { face: string }[],
  used: ReadonlyMap<string, number>,
): string => {
  const fewest = Math.min(...faces.map(({ face }) => used.get(face) ?? 0));
  const free = faces.filter(({ face }) => (used.get(face) ?? 0) === fewest);
  const pull = ({ face }: { face: string }) => trait(person, `face:${face}`);
  return free.reduce((best, next) => (pull(next) < pull(best) ? next : best)).face;
};

/**
 * What somebody without a saved look chooses from: the faces they have always chosen from, and the
 * others only once a teammate has each of those. So nobody who has been seen before looks different.
 */
export const facesAsBefore = (used: ReadonlyMap<string, number>): readonly PlayerFace[] =>
  FIRST_FACES.every(({ face }) => used.get(face)) ? PLAYER_FACES : FIRST_FACES;

/** A reliever's face counts as this much of a use: he sits far off, so his is shared first. */
export const BULLPEN_USE = 0.1;

const NO_BEARD: Beard = { goatee: 0, full: 0, scruff: 0 };

const beardOf = (person: string, bearded = false): Beard => {
  if (bearded) return NO_BEARD;
  const kind = trait(person, "beard");
  const thick = 0.7 + 0.3 * trait(person, "beard-thickness");
  if (kind < 0.12) return { ...NO_BEARD, goatee: thick };
  if (kind < 0.26) return { ...NO_BEARD, full: thick, scruff: 0.4 };
  if (kind < 0.38) return { ...NO_BEARD, scruff: thick };
  // A few days without shaving.
  if (kind < 0.55) return { ...NO_BEARD, full: 0.45 * thick, scruff: 0.25 };
  return NO_BEARD;
};

/** Gives a chosen face the complexion and beard of one person. */
export const finishFace = (person: string, face: string): FaceLook => {
  const { bearded, tints = [1] } = PLAYER_FACES.find((one) => one.face === face)!;
  const tint = tints[Math.floor(trait(person, "tint") * tints.length)];
  return { face, tint, beard: beardOf(person, bearded) };
};
