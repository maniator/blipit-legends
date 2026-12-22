import type { Drawing } from "../art";
import { bothSides, circle, fill, outlined, outlinedLine } from "../art";
import { CREAM } from "../capColors";
import { mix, tint } from "../colorMath";

export const crown: Drawing = (colors) => [
  outlined(
    "M-23 6-27 -22C-20 -18 -15 -15 -13 -10-11 -18-5 -24 0 -32 5 -24 11 -18 13 -10 15 -15 20 -18 27 -22L23 6C10 9-10 9-23 6Z",
    colors.object,
  ),
  bothSides(outlined(circle(27, -23, 3.6), CREAM)),
  outlined(circle(0, -33, 4.4), CREAM),
];

export const knightHelmet: Drawing = (colors) => [
  outlined(
    "M-4 -36C-2 -50 18 -52 32 -40 40 -33 41 -22 38 -12 34 -22 28 -25 20 -26 14 -29 4 -30 -3 -31Z",
    colors.darkLetter ? "#fff" : tint(colors.outline, 0.45),
  ),
  outlined("M-20 -14C-20 -30 -10 -36 1 -36S21 -30 21 -14L19 9C12 15 -11 15 -18 9Z", colors.object),
  outlined("M-3 -37H4L3 -17H-2Z", CREAM),
  fill("M-20 -17H21V-9H-20Z", colors.outline),
  outlined("M-22 -21H23V-15H-22Z", CREAM),
];

export const spartanHelmet: Drawing = (colors) => [
  outlined(
    "M-3 -30C-28 -26 -34 -8 -31 12L-20 6C-22 -8-14 -18-2 -20Z",
    mix(colors.object, colors.outline, 0.4),
  ),
  outlined(
    "M-16 -6C-16 -24 -6 -31 5 -31 18 -31 24 -20 23 -9L10 -9 9 -5 22 -3 18 13 6 7 4 13H-12Z",
    colors.object,
  ),
  fill("M7 -13 24 -10 23 -3 9 -5 8 13 3 13 1 -8Z", colors.outline),
];

export const vikingHelmet: Drawing = (colors) => [
  bothSides(outlined("M17 -9C27 -11 29 -21 25 -33 38 -24 38 -1 18 3Z", CREAM)),
  outlined("M-21 5C-21 -18 -10 -28 0 -28S21 -18 21 5Z", colors.object),
  outlined("M-3.4 -29H3.4V5H-3.4Z", CREAM),
  outlined("M-23 -1H23V7H-23Z", CREAM),
];

export const halo: Drawing = (colors) => [
  outlinedLine("M-20 -16C-20 -26 20 -26 20 -16S-20 -6 -20 -16Z", 5, colors.object),
];
