import type { Drawing } from "../art";
import { dots, fill, inside, outlined } from "../art";
import { shade, tint } from "../colorMath";

export const carrot: Drawing = (colors) => [
  outlined(
    "M0 -30C-12 -38 -12 -48 -8 -54-4 -50-2 -48 0 -52 2 -48 4 -50 8 -54 12 -48 12 -38 0 -30Z",
    shade(colors.object, 0.4),
  ),
  outlined("M-12 -30C-10 -38 10 -38 12 -30 13 -8 6 30 0 50-6 30-13 -8-12 -30Z", colors.object),
];

const PICKLE =
  "M2 -46C16 -47 19 -34 17 -20 16 -6 18 8 19 24 20 42 10 49 1 48-12 48-16 36-15 22-14 8-17 -4-17 -20-17 -36-11 -46 2 -46Z";

export const pickle: Drawing = (colors) => [
  outlined(PICKLE, colors.object),
  inside(PICKLE, [
    fill("M9 -50C14 -30 10 -10 12 10 14 30 12 40 4 50H24V-50Z", shade(colors.object, 0.25)),
    fill(
      "M-11 -34C-9 -40 -5 -42 0 -42-6 -37-8 -30-8 -20-10 -24-12 -29-11 -34Z",
      tint(colors.object, 0.55),
    ),
    dots(
      [
        [-6, -10, 2.8],
        [5, -25, 2.8],
        [4, 1, 2.8],
        [-6, 14, 2.8],
        [6, 20, 2.8],
        [-4, 33, 2.8],
        [6, 37, 2.8],
        [13, -8, 2.8],
      ],
      tint(colors.object, 0.55),
    ),
  ]),
  outlined("M-3 -44C-5 -50-3 -55 2 -56L7 -53C4 -51 4 -48 5 -44Z", shade(colors.object, 0.3)),
];
