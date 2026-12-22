import type { Art, Drawing } from "../art";
import { fill, outlined, outlinedLine } from "../art";
import { CREAM } from "../capColors";
import { shade, tint } from "../colorMath";

export const steamPuff: Art = outlinedLine("M0 0C-9 -8 9 -14 0 -22-5 -27-1 -32 4 -34", 5.4, CREAM);

export const flame: Drawing = (colors) => [
  outlined(
    "M0 4C-14 4 -21 -5 -18 -17 -16 -14 -14 -13 -12 -13 -14 -25 -7 -33 1 -42 1 -34 4 -31 8 -27 9 -30 9 -32 9 -35 17 -28 20 -20 19 -11 18 -2 11 4 0 4Z",
    colors.object,
  ),
  fill(
    "M0 4C-8 4 -11 -1 -10 -8 -8 -6 -7 -6 -6 -6 -6 -14 -2 -18 2 -23 3 -17 11 -14 10 -5 9 1 6 4 0 4Z",
    colors.creamObject ? tint(colors.outline, 0.5) : CREAM,
  ),
];

export const stormCloud: Drawing = (colors) => [
  outlined(
    "M2 -8-8 8H-1L-5 22 11 3H4L10 -8Z",
    colors.darkLetter ? CREAM : tint(colors.object, 0.6),
  ),
  outlined(
    "M-20 -2C-33 -2 -33 -19 -20 -19-19 -30-4 -34 3 -26 11 -34 25 -28 23 -17 34 -17 34 -2 22 -2Z",
    colors.object,
  ),
];

export const leaf: Drawing = (colors) => [
  outlined("M-3 5C-3 -8 -2 -16 4 -22L9 -19C5 -13 4 -6 4 5Z", shade(colors.object, 0.4)),
  outlined("M4 -12C10 -28 24 -30 34 -27 31 -14 20 -6 4 -12Z", colors.object),
];
