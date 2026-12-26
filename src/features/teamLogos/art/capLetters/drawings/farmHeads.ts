import type { Art, Drawing } from "../art";
import { bothSides, circle, fill, outlined, place, symmetric } from "../art";
import type { CapColors } from "../capColors";
import { CREAM } from "../capColors";
import { shade, tint } from "../colorMath";
import { eyes, nose } from "./faceParts";

export const bull: Drawing = (colors) => [
  bothSides([
    outlined("M10 -24C20 -22 25 -27 23 -40 33 -33 33 -13 12 -14Z", CREAM),
    outlined("M13 -14C19 -17 25 -15 27 -11 23 -7 17 -7 13 -9Z", colors.object),
  ]),
  outlined(
    symmetric(-27, [
      [9, -27, 16, -24, 16, -16],
      [16, -9, 14, -6, 14, 1],
      [14, 8, 8, 11, 0, 11],
    ]),
    colors.object,
  ),
  outlined(
    symmetric(-36, [
      [7, -37, 16, -32, 17, -23],
      [15, -24, 15, -24, 13, -23],
      [10, -19],
      [7, -22],
      [4, -16],
      [0, -20],
    ]),
    shade(colors.object, 0.45),
  ),
  fill(circle(0, 2.6, 11.4, 7.2), CREAM),
  eyes(colors, { x: 9, y: -11.5, scale: 0.9 }),
  bothSides(fill(circle(4.6, 1.5, 2, 2.5), colors.outline)),
];

export const horse: Drawing = (colors) => [
  place({ x: 3, y: 0 }, [
    outlined("M-6 -34C-16 -34 -25 -22 -24 10H-6Z", shade(colors.object, 0.5)),
    outlined(
      "M-14 10C-18 -8 -16 -28 -2 -34L-1 -43 6 -36C12 -33 15 -29 17 -23L25 -10C28 -5 24 1 18 0L14 -3C9 -3 6 0 5 10Z",
      colors.object,
    ),
    outlined(
      "M-3 -44C-14 -42 -20 -30 -18 -20L-13 -25-14 -14-8 -22-7 -14C-2 -22 0 -32 4 -36Z",
      shade(colors.object, 0.5),
    ),
    fill("M2 -25 11 -22C9 -18 4 -18 2 -25Z", colors.outline),
    fill(circle(21.5, -7, 1.5, 2), colors.outline),
  ]),
];

export const pig: Drawing = (colors) => [
  bothSides(
    outlined("M6 -27C12 -38 20 -38 24 -36 24 -27 21 -21 17 -17Z", shade(colors.object, 0.2)),
  ),
  outlined(
    symmetric(-32, [
      [14, -32, 23, -24, 23, -11],
      [23, 3, 13, 9, 0, 9],
    ]),
    colors.object,
  ),
  eyes(colors, { x: 11, y: -17 }),
  outlined(circle(0, -5, 9.4, 7), tint(colors.object, 0.4)),
  bothSides(fill(circle(3.4, -5, 1.7, 2.6), colors.outline)),
];

const ear = (colors: CapColors): Art =>
  outlined("M13 -20C18 -26 25 -27 30 -24 28 -17 20 -13 13 -14Z", colors.object);

export const deer: Drawing = (colors) => [
  bothSides([
    outlined(
      "M5 -26C9 -30 8 -35 6 -42 5 -46 10 -47 11 -43L12.5 -37C15 -39 15.5 -42 15 -47 15 -51 20 -51 20 -47 20.5 -42 20 -38 18 -35 21 -35 24 -37 26 -41 28 -44 32 -42 30.5 -38.5 27 -31 20 -28 12 -23Z",
      CREAM,
    ),
    ear(colors),
  ]),
  outlined(
    symmetric(-29, [
      [9, -29, 15, -25, 15, -17],
      [15, -9, 10, -6, 9, 2],
      [9, 8, 5, 10, 0, 10],
    ]),
    colors.object,
  ),
  fill(circle(0, 2, 7.4, 6.6), CREAM),
  eyes(colors, { x: 8, y: -15, scale: 0.95 }),
  nose(colors, 0.5, 5),
];

export const moose: Drawing = (colors) => [
  bothSides([
    outlined(
      "M5 -28C10 -31 13 -35 14 -40 18 -38 19 -40 19 -47 23 -45 24 -45 25 -50 29 -46 31 -46 34 -50 37 -40 34 -29 23 -26 16 -24 11 -23 7 -22Z",
      CREAM,
    ),
    ear(colors),
  ]),
  outlined(
    symmetric(-29, [
      [9, -29, 14, -25, 14, -17],
      [14, -10, 18, -8, 18, 0],
      [18, 8, 10, 11, 0, 11],
    ]),
    colors.object,
  ),
  fill(circle(0, 2, 14, 7), CREAM),
  eyes(colors, { x: 8, y: -15, scale: 0.95 }),
  bothSides(fill(circle(6, 0, 2.2, 2.8), colors.outline)),
];
