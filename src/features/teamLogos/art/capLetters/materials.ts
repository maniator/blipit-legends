import type { Art, Drawing } from "./art";
import { dots, fill, line } from "./art";
import type { CapColors } from "./capColors";
import { CREAM } from "./capColors";
import { mix, shade, tint } from "./colorMath";
import {
  butterPat,
  cherry as cherryOnTop,
  hamburger,
  leafyStem,
  marshmallows,
  muffinTop,
  noodleBowl,
  peeledBanana,
  potLid,
  softPretzel,
  tacoShell,
} from "./drawings/foodToppers";

/** What a letter is made of. Marks are in font units: about 0 to 120 across, -80 to 0 down. */
export interface Material {
  color: (colors: CapColors) => string;
  marks?: Drawing;
  topper?: Drawing;
  /** The topper has to stand level, or it would spill. */
  levelTopper?: boolean;
  /** The topper is only for the plain letter, never next to an animal or a thing. */
  topperAloneOnly?: boolean;
  bitten?: boolean;
}

/** Icing or sauce that covers the top of the letter down to about `y`. */
const drip = (y: number): string =>
  `M-9 -90V${y}C-4 ${y + 8} 4 ${y + 8} 8 ${y}S17 ${y - 9} 21 ${y}V${y + 9}C21 ${y + 18} 34 ${y + 18} 34 ${y + 9}V${y - 1}C35 ${y - 9} 44 ${y - 9} 46 ${y}S56 ${y + 9} 59 ${y}V${y + 4}C59 ${y + 13} 72 ${y + 13} 72 ${y + 4}V${y - 3}C74 ${y - 11} 84 ${y - 10} 87 ${y}S99 ${y + 8} 104 ${y}S118 ${y - 6} 130 ${y}V-90Z`;

const dripping = (y: number, color: string, colors: CapColors): Art => [
  fill(drip(y), color),
  line(drip(y), 2.6, colors.outline),
];

const letterColor = (colors: CapColors): string => colors.letter;
const objectColor = (colors: CapColors): string => colors.object;
/** On cream details a pale object would vanish, so the letter's own color steps in. */
const objectOrLetter = (colors: CapColors): string =>
  colors.paleObject ? colors.letter : colors.object;

export const donut: Material = {
  color: (colors) =>
    colors.paleObject ? mix(CREAM, colors.outline, 0.22) : mix(CREAM, colors.object, 0.24),
  marks: (colors) => dripping(-44, objectOrLetter(colors), colors),
  bitten: true,
};

export const waffle: Material = {
  color: (colors) => (colors.paleObject ? mix(CREAM, colors.outline, 0.14) : colors.object),
  marks: (colors) =>
    line(
      "M-10 -13H130M-10 -28H130M-10 -43H130M-10 -58H130M-10 -72H130M8 -90V10M23 -90V10M38 -90V10M53 -90V10M68 -90V10M83 -90V10M98 -90V10M113 -90V10",
      4,
      shade(colors.object, 0.4),
    ),
  topper: butterPat,
};

export const cookie: Material = {
  color: (colors) =>
    colors.paleObject ? mix(CREAM, colors.outline, 0.16) : tint(colors.object, 0.25),
  marks: (colors) =>
    dots(
      [
        [13, -66, 4],
        [33, -70, 3.4],
        [52, -66, 4.4],
        [20, -44, 4],
        [62, -50, 3.6],
        [28, -22, 4],
        [14, -8, 3.8],
        [42, -6, 3.6],
        [62, -14, 4],
        [88, -60, 4],
        [100, -30, 4],
        [78, -26, 3.4],
        [46, -34, 3],
      ],
      colors.outline,
    ),
  bitten: true,
};

export const cheese: Material = {
  color: objectColor,
  marks: (colors) =>
    dots(
      [
        [13, -66, 5],
        [36, -72, 4],
        [60, -66, 6],
        [20, -40, 6],
        [62, -42, 4],
        [30, -14, 5],
        [10, -8, 4],
        [60, -12, 6],
        [88, -56, 5],
        [100, -20, 6],
      ],
      shade(colors.object, 0.35),
    ),
  bitten: true,
};

export const cupcake: Material = {
  color: letterColor,
  marks: (colors) => dripping(-48, colors.object, colors),
  topper: cherryOnTop,
};

export const cocoa: Material = {
  color: objectOrLetter,
  marks: (colors) => dripping(-50, CREAM, colors),
  topper: marshmallows,
};

export const fruit: Material = { color: objectColor, topper: leafyStem };

export const pumpkin: Material = {
  color: objectColor,
  marks: (colors) =>
    line(
      "M14 -90C8 -50 8 -30 14 10M36 -90C32 -50 32 -30 36 10M58 -90C62 -50 62 -30 58 10M82 -90C88 -50 88 -30 82 10M104 -90V10",
      3,
      shade(colors.object, 0.4),
    ),
  topper: leafyStem,
};

export const pizza: Material = {
  color: objectOrLetter,
  marks: (colors) => [
    dripping(-34, CREAM, colors),
    dots(
      [
        [14, -62, 7],
        [40, -66, 6],
        [62, -56, 7],
        [86, -64, 7],
        [106, -56, 6],
        [26, -42, 5],
      ],
      colors.paleObject ? colors.letter : shade(colors.object, 0.1),
    ),
  ],
  bitten: true,
};

export const biscuit: Material = {
  color: (colors) =>
    colors.paleObject ? mix(CREAM, colors.outline, 0.12) : tint(colors.object, 0.3),
  marks: (colors) => [
    line(
      "M-10 -30C10 -36 20 -24 40 -30S70 -36 80 -29 110 -34 130 -28M-10 -44C10 -40 26 -50 44 -44S80 -40 130 -45",
      2.4,
      shade(colors.object, 0.35),
    ),
    fill(drip(-60), colors.paleObject ? colors.letter : CREAM),
    line(drip(-60), 2.4, colors.outline),
  ],
  topper: butterPat,
};

export const pickleSkin: Material = {
  color: objectColor,
  marks: (colors) =>
    dots(
      [
        [12, -66, 2.8],
        [30, -70, 2.8],
        [50, -66, 2.8],
        [20, -50, 2.8],
        [64, -52, 2.8],
        [14, -32, 2.8],
        [30, -22, 2.8],
        [12, -8, 2.8],
        [42, -8, 2.8],
        [62, -18, 2.8],
        [86, -62, 2.8],
        [100, -40, 2.8],
        [90, -16, 2.8],
        [76, -36, 2.8],
      ],
      tint(colors.object, 0.55),
    ),
  topper: leafyStem,
  topperAloneOnly: true,
};

export const gumbo: Material = { color: letterColor, topper: potLid, levelTopper: true };
export const noodle: Material = { color: letterColor, topper: noodleBowl, levelTopper: true };
export const banana: Material = { color: letterColor, topper: peeledBanana, levelTopper: true };
export const taco: Material = { color: letterColor, topper: tacoShell };
export const pretzel: Material = { color: letterColor, topper: softPretzel };
export const burger: Material = { color: letterColor, topper: hamburger };
export const muffin: Material = { color: letterColor, topper: muffinTop };
