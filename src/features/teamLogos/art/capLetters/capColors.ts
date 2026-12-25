import { luminance } from "@blipit/league";

import type { TeamColors } from "@storage/types";

import { contrast, hueDistance, mix, tint } from "./colorMath";

export const CREAM = "#fff6e4";
const FALLBACK = "#334455";

export interface CapColors {
  /** The cap itself. */
  cap: string;
  letter: string;
  /** The thing the team is named after. */
  object: string;
  outline: string;
  /** For thin dark parts right on the cap: the outline color, or cream where that would vanish. */
  onCap: string;
  /** For badges on an object: cream, or the outline color on a cream object. */
  onObject: string;
  /** On a light cap the letter is dark, with a cream edge. */
  darkLetter: boolean;
  /** The object is exactly the cream its details are drawn in, so they need another color. */
  creamObject: boolean;
  /** The object is too light to stand out from cream. */
  paleObject: boolean;
}

const DARK = 0.05;

const outlineFor = (primary: string, secondary: string): string => {
  const primaryLight = luminance(primary);
  const secondaryLight = luminance(secondary);
  if (primaryLight < DARK) return mix(primary, "#05060c", 0.45);
  if (secondaryLight < DARK) return mix(secondary, "#05060c", 0.35);
  return mix(primaryLight < secondaryLight ? primary : secondary, "#07070f", 0.8);
};

const lookDifferent = (a: string, b: string): boolean =>
  contrast(a, b) > 1.25 || hueDistance(a, b) > 0.12;

const hexOr = (color: string, fallback: string): string =>
  /^#[0-9a-f]{6}$/i.test(color) ? color : fallback;

/** Cloth that isn't the cap's color, such as a home jersey, and the club's color for letters on it. */
export interface PaleCloth {
  cloth: string;
  letter: string;
}

/** On white or gray the letter wears the club's color, since cream would vanish. */
const onPaleCloth = (colors: CapColors, team: TeamColors, { cloth, letter }: PaleCloth) => {
  const shows = (color: string) => lookDifferent(color, cloth) && lookDifferent(color, letter);
  const object =
    [colors.object, hexOr(team.secondary, FALLBACK), hexOr(team.primary, FALLBACK)].find(shows) ??
    mix(letter, cloth, 0.5);
  return {
    cap: cloth,
    letter,
    object,
    outline: colors.outline,
    onCap: colors.outline,
    onObject: object === CREAM ? colors.outline : CREAM,
    darkLetter: false,
    creamObject: object === CREAM,
    paleObject: contrast(object, CREAM) < 1.3,
  };
};

/** `darkAnimal` is for ravens, panthers and pirates: they stay close to the cap instead of cream. */
export const capColorsFor = (
  team: TeamColors,
  darkAnimal = false,
  paleCloth?: PaleCloth,
): CapColors => {
  const cap = hexOr(team.primary, FALLBACK);
  const secondary = hexOr(team.secondary, FALLBACK);
  const outline = outlineFor(cap, secondary);
  const darkLetter = contrast(CREAM, cap) < 2;
  const letter = darkLetter ? outline : CREAM;

  const objectFromCap = (): string => {
    if (darkAnimal) return tint(cap, darkLetter ? 0.75 : 0.4);
    if (darkLetter) return CREAM;
    return tint(cap, contrast(cap, outline) > 2.2 ? 0.5 : 0.6);
  };
  const secondaryShows =
    contrast(secondary, cap) >= 1.7 &&
    contrast(secondary, outline) >= 2.1 &&
    lookDifferent(secondary, letter);
  const object = secondaryShows ? secondary : objectFromCap();

  const onCap = {
    cap,
    letter,
    object,
    outline,
    onCap: contrast(outline, cap) < 2 ? CREAM : outline,
    onObject: object === CREAM ? outline : CREAM,
    darkLetter,
    creamObject: object === CREAM,
    paleObject: contrast(object, CREAM) < 1.3,
  };
  return paleCloth ? onPaleCloth(onCap, team, paleCloth) : onCap;
};
