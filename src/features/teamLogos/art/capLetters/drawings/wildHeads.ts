import type { Drawing } from "../art";
import { bothSides, circle, fill, inside, line, outlined, outlinedLine, symmetric } from "../art";
import { CREAM } from "../capColors";
import { mix, shade } from "../colorMath";
import { eyes } from "./faceParts";

export const shark: Drawing = (colors) => [
  outlined("M-5 -32C-4 -42 1 -49 8 -51 7 -44 8 -38 12 -31Z", colors.object),
  outlined(
    symmetric(-39, [
      [10, -38, 20, -24, 23, -8],
      [24, 0, 22, 8, 20, 12],
      [14, 10, 8, 9, 0, 9],
    ]),
    colors.object,
  ),
  fill(
    symmetric(-13, [
      [9, -13, 17, -7, 20, 11],
      [14, 9, 7, 8, 0, 8],
    ]),
    colors.outline,
  ),
  bothSides(
    fill(
      "M0 -13C9 -13 16 -8 19 4L14 2 13 -4 9 -2 7 -8 3.4 -4 0 -9.6ZM0 8 3 2 6.4 8.4 9.4 3 12.6 9 15 5 18 10.4Z",
      "#fff",
    ),
  ),
  eyes(colors, { x: 12.5, y: -20.5, scale: 0.8 }),
];

export const snake: Drawing = (colors) => [
  outlined(
    symmetric(-40, [
      [15, -41, 26, -31, 24, -17],
      [22, -5, 12, 3, 9, 12],
      [4, 13, 2, 13, 0, 13],
    ]),
    shade(colors.object, 0.28),
  ),
  fill(
    symmetric(-33, [
      [10, -33, 20, -28, 19, -17],
      [17, -6, 8, 0, 6, 12],
      [0, 12],
    ]),
    CREAM,
  ),
  outlined(
    symmetric(-34, [
      [8, -34, 13, -28, 12, -20],
      [11, -12, 6, -8, 0, -8],
    ]),
    colors.object,
  ),
  eyes(colors, { x: 6.6, y: -20, scale: 0.85 }),
  line(
    "M0 -9V0M0 -1-3.4 4M0 -1 3.4 4",
    2.4,
    colors.creamObject ? colors.outline : mix(colors.object, "#c8102e", 0.8),
  ),
];

const BEE_HEAD = symmetric(-34, [
  [13, -34, 20, -26, 20, -14],
  [20, 0, 12, 9, 0, 9],
]);

export const bee: Drawing = (colors) => [
  bothSides([
    line("M5 -30C7 -40 12 -42 16 -42", 2.6, colors.onCap),
    fill(circle(17, -42, 3), colors.onCap),
    outlined("M15 -20C24 -36 38 -34 38 -24 38 -14 26 -10 15 -12Z", "#fff"),
  ]),
  outlined(BEE_HEAD, colors.object),
  inside(BEE_HEAD, [fill("M-30 -34H30V-27H-30ZM-30 -5H30V2H-30Z", colors.outline)]),
  eyes(colors, { x: 9, y: -16, scale: 1.1 }),
  line("M-4 6C-2 7 2 7 4 6", 1.6, colors.outline),
];

export const frog: Drawing = (colors) => [
  outlined(
    symmetric(-27, [
      [14, -28, 25, -19, 25, -7],
      [25, 4, 14, 9, 0, 9],
    ]),
    colors.object,
  ),
  bothSides([
    outlined(circle(12.5, -27, 9), colors.object),
    fill(circle(12.5, -27.5, 6), "#fff"),
    fill(circle(11.4, -27, 3.2), colors.outline),
  ]),
  line("M-17 -8C-8 1 8 1 17 -8", 2.4, colors.outline),
];

export const octopus: Drawing = (colors) => [
  bothSides([
    outlinedLine("M6 0C10 12 22 10 28 2 32 -4 39 0 36 6", 8, colors.object),
    outlinedLine("M5 0C4 12 8 20 15 22 21 23 23 17 19 15", 8, colors.object),
  ]),
  outlined(
    symmetric(-41, [
      [17, -41, 25, -28, 20, -14],
      [18, -8, 17, -4, 17, 3],
      [17, 9, 8, 9, 0, 9],
    ]),
    colors.object,
  ),
  eyes(colors, { x: 8.5, y: -15, scale: 1.15 }),
];
