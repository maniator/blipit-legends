import type { Drawing } from "../art";
import { bothSides, circle, fill, line, outlined, symmetric } from "../art";
import { CREAM } from "../capColors";
import { shade, tint } from "../colorMath";
import { eyes, nose } from "./faceParts";

export const fox: Drawing = (colors) => [
  bothSides([
    outlined("M3 -24C7 -34 14 -41 19 -43 22 -34 22 -24 19 -14Z", colors.object),
    fill("M9.5 -26C11.5 -31 14.5 -35 17 -37 18 -31 18 -26 17 -21Z", colors.outline),
  ]),
  outlined(
    symmetric(-29, [
      [8, -29, 15, -26, 18, -19],
      [20, -14, 23, -9, 27, -5],
      [20, -3, 13, 1, 8, 5],
      [5, 8, 2.5, 9.5, 0, 9.5],
    ]),
    colors.object,
  ),
  bothSides(
    fill(
      "M26 -4.9C20 -3 13 1 8 5 5 8 2.5 9.5 0 9.5V2C3 -2 5 -8 11 -8.5 17 -9 21 -7 26 -4.9Z",
      CREAM,
    ),
  ),
  eyes(colors, { x: 9, y: -14.5, scale: 1.05 }),
  nose(colors, 5, 4),
];

export const wolf: Drawing = (colors) => [
  bothSides([
    outlined("M4 -26C7 -34 11 -40 16 -44 20 -36 21 -28 20 -16Z", colors.object),
    fill("M10 -28C11.5 -32 13.5 -35 15.4 -37 17 -32 17.6 -28 17 -22Z", colors.outline),
  ]),
  outlined(
    symmetric(-30, [
      [9, -30, 17, -27, 20, -18],
      [24, -12],
      [21, -10],
      [24, -4],
      [19, -3],
      [20, 3],
      [13, 3],
      [10, 8, 6, 12, 0, 12],
    ]),
    colors.object,
  ),
  fill(
    symmetric(-14, [
      [3, -12, 4, -6, 8, -3],
      [14, -1, 16, 1, 19, 2],
      [13, 3],
      [10, 8, 6, 12, 0, 12],
    ]),
    CREAM,
  ),
  fill(
    symmetric(-29, [
      [4, -29, 5, -24, 2, -13],
      [1, -12, 0.5, -12, 0, -12],
    ]),
    shade(colors.object, 0.35),
  ),
  eyes(colors, { x: 10, y: -13.5, scale: 1.05 }),
  nose(colors, 2, 4.6),
];

export const bear: Drawing = (colors) => [
  bothSides([
    outlined(circle(15.5, -30, 7.6), colors.object),
    fill(circle(15.5, -30, 3.6), shade(colors.object, 0.4)),
  ]),
  outlined(
    symmetric(-35, [
      [14, -35, 23, -27, 23, -13],
      [23, 2, 13, 9, 0, 9],
    ]),
    colors.object,
  ),
  fill(circle(0, -1, 11.5, 8.6), CREAM),
  eyes(colors, { x: 9.5, y: -15.5, scale: 1.05 }),
  nose(colors, -5, 5.4),
];

export const otter: Drawing = (colors) => [
  bothSides(outlined(circle(18, -25, 4.8), colors.object)),
  outlined(
    symmetric(-34, [
      [12, -34, 20, -28, 21, -17],
      [25, -10, 22, 8, 0, 9],
    ]),
    colors.object,
  ),
  bothSides(fill("M0 -7C5 -11 19 -9 19 -1.5 19 6 6 8 0 8Z", CREAM)),
  bothSides(fill(circle(9.5, -17, 3.4), colors.outline)),
  nose(colors, -8.5, 5.6),
];

export const beaver: Drawing = (colors) => [
  otter(colors),
  outlined("M-4 0H4V8C4 9.4-4 9.4-4 8Z", "#fff"),
];

export const rabbit: Drawing = (colors) => [
  bothSides([
    outlined("M2 -28C1 -44 5 -53 10 -53S18 -42 14 -26Z", colors.object),
    fill("M6 -31C5.6 -42 7.5 -48 10 -48S13.4 -40 11 -30Z", tint(colors.object, 0.5)),
  ]),
  outlined(
    symmetric(-33, [
      [12, -33, 20, -26, 20, -14],
      [22, 0, 13, 9, 0, 9],
    ]),
    colors.object,
  ),
  bothSides(fill("M0 -5C5 -8 14 -6 14 0S5 8 0 6Z", CREAM)),
  eyes(colors, { x: 9.5, y: -15.5 }),
  nose(colors, -6, 3.8),
  outlined("M-3.8 2H3.8V9C3.8 10-3.8 10-3.8 9Z", "#fff"),
];

export const ape: Drawing = (colors) => [
  bothSides(outlined(circle(20, -16, 6.5), CREAM)),
  outlined(
    symmetric(-36, [
      [13, -37, 21, -28, 21, -15],
      [21, 2, 12, 9, 0, 9],
    ]),
    colors.object,
  ),
  bothSides(fill("M0 -19C4 -27 17 -26 16 -15 16 -10 13 -9 13 -5 13 6 5 7 0 7Z", CREAM)),
  eyes(colors, { x: 7.6, y: -15, scale: 0.9 }),
  bothSides(fill(circle(2, -6.5, 1.3), colors.outline)),
  line("M-6 0C-3 3 3 3 6 0", 1.8, colors.outline),
];
