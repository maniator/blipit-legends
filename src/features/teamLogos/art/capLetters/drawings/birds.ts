import type { Drawing } from "../art";
import { bothSides, circle, fill, outlined, symmetric } from "../art";
import type { CapColors } from "../capColors";
import { CREAM } from "../capColors";
import { tint } from "../colorMath";
import { eyes } from "./faceParts";

export const owl: Drawing = (colors) => [
  outlined(
    symmetric(-30, [
      [8, -30, 14, -33, 22, -40],
      [24, -30, 24, -20, 23, -14],
      [22, 2, 12, 9, 0, 9],
    ]),
    colors.object,
  ),
  bothSides([
    outlined(circle(9.6, -14, 10), CREAM),
    fill(circle(9, -14, 6), colors.outline),
    fill(circle(11, -16, 2), "#fff"),
  ]),
  outlined("M0 -12C5 -10 4 -4 0 1-4 -4-5 -10 0 -12Z", tint(colors.object, 0.5)),
];

const birdHead =
  (feathers: string, beak: string): Drawing =>
  (colors) => [
    outlined(
      symmetric(-38, [
        [6, -41, 8, -40, 5, -36],
        [15, -35, 20, -27, 20, -17],
        [25, -9],
        [19, -9],
        [21, -1],
        [14, -2],
        [14, 5],
        [8, 4],
        [0, 12],
      ]),
      feathers,
    ),
    outlined(
      symmetric(-14, [
        [6, -14, 9, -9, 8, -2],
        [7, 6, 3, 9, 0, 17],
      ]),
      beak,
    ),
    eyes(colors, { x: 11, y: -17.5, scale: 1.15 }),
  ];

/** A cream beak needs feathers in another color. */
const darkBeak = (colors: CapColors): string =>
  tint(colors.creamObject ? colors.outline : colors.object, 0.25);

export const bird: Drawing = (colors) =>
  birdHead(colors.object, colors.creamObject ? darkBeak(colors) : CREAM)(colors);

export const eagle: Drawing = (colors) => birdHead("#fff", darkBeak(colors))(colors);
