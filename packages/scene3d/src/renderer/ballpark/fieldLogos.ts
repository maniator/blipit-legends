import { SRGBColorSpace, Texture } from "three";

import { inkOn } from "../ink";
import { paintRow } from "../logoRow";
import type { DrawFieldLogo, QualityLevel, TeamLook } from "../types";

/**
 * The logos on the grass beside home plate: the game's own on the third-base side, and the home
 * team's on the first-base side, in front of its dugout. `field/logos.ts` says where, and the
 * ground's shader sprays them on the blades.
 */

/** Height in pixels of the texture, a row of two square drawings. */
const HEIGHT: Record<QualityLevel, number> = { low: 256, medium: 512, high: 512, ultra: 1024 };

const CREAM = "#FCEBC8";
const INK = "#08221F";
const GOLD = "#F6A62A";
const RED = "#E8512B";

const HAT =
  '<path d="M-68,-16C-80,-84 -44,-124 6,-124C50,-124 76,-100 78,-67C28,-72 -20,-54 -42,-20C-43,-18 -44,-15 -45,-12L-56,-9C-63,-7 -67,-10 -68,-16Z"/>';
const BUTTON = '<rect x="-10" y="-139" width="32" height="20" rx="10"/>';
const BRIM =
  '<path d="M-34,-15C-16,-46 30,-63 76,-58C112,-54 137,-31 138,-12C138,-2 129,-1 120,-5C82,-23 28,-27 -20,-7C-29,-3 -39,-6 -34,-15Z"/>';
const MOUSTACHE =
  '<path transform="translate(28,34)" d="M0,-8C12,-24 38,-24 56,-6C68,6 82,10 89,1C94,-6 90,-13 83,-13C72,-13 69,-27 81,-30C101,-34 116,-14 110,10C102,38 72,50 42,43C22,38 8,29 0,16C-8,29 -22,38 -42,43C-72,50 -102,38 -110,10C-116,-14 -101,-34 -81,-30C-69,-27 -72,-13 -83,-13C-90,-13 -94,-6 -89,1C-82,10 -68,6 -56,-6C-38,-24 -12,-24 0,-8Z"/>';
const NOSE = '<circle cx="28" cy="9" r="20"/>';
/** Between brim and moustache, where grass would show through as a sliver. */
const FACE = '<path d="M-30,-6L120,-6L104,22L-48,22Z"/>';

const ALL = HAT + BUTTON + BRIM + MOUSTACHE + FACE;
const layer = (color: string, stroke: number, shapes: string, edge = color): string =>
  `<g fill="${color}" stroke="${edge}" stroke-width="${stroke}" paint-order="stroke">${shapes}</g>`;

/** The mark from the back of the players' caps: `scripts/characters/league-mark`. */
export const BLIPIT_LOGO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-144 -202 344 344"><g transform="translate(28,-30) scale(1.28) translate(-28,30)" stroke-linejoin="round">${[
  layer(CREAM, 34, ALL),
  layer(INK, 18, ALL),
  layer(GOLD, 0, HAT),
  layer(RED, 0, BUTTON),
  layer(CREAM, 9, MOUSTACHE, INK),
  layer(RED, 9, BRIM, INK),
  layer(GOLD, 9, NOSE, INK),
].join("")}</g></svg>`;

const escaped = (text: string): string =>
  text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** For a team that has no logo: its letters on a disc, in its colors. */
export const plainLogo = ({ primary, secondary, abbreviation }: TeamLook): string => {
  const size = abbreviation.length > 2 ? 34 : 44;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="${CREAM}"/><circle cx="50" cy="50" r="41" fill="${primary}" stroke="${secondary}" stroke-width="5"/><text x="50" y="50" dy="0.35em" text-anchor="middle" font-family="Arial, Helvetica, sans-serif" font-weight="800" font-size="${size}" fill="${inkOn(primary)}">${escaped(abbreviation)}</text></svg>`;
};

const logoOf = async (home: TeamLook, draw: DrawFieldLogo | undefined): Promise<string> => {
  try {
    return (await draw?.(home)) ?? plainLogo(home);
  } catch (error) {
    console.warn("[broadcast] Could not draw the home team's logo for the field:", error);
    return plainLogo(home);
  }
};

/** Never fails: without a picture the grass stays plain. */
export const loadFieldLogos = async (
  home: TeamLook,
  options: { quality: QualityLevel; anisotropy: number; draw?: DrawFieldLogo },
): Promise<Texture> => {
  const texture = new Texture();
  try {
    const row = [BLIPIT_LOGO, await logoOf(home, options.draw)];
    const pixels = await paintRow(row, HEIGHT[options.quality]);
    if (!pixels) return texture;
    texture.image = pixels;
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = options.anisotropy;
    texture.needsUpdate = true;
  } catch (error) {
    console.warn("[broadcast] Could not paint the logos on the field:", error);
  }
  return texture;
};
