import type { Art, Drawing } from "../art";
import { bothSides, fill, outlined, symmetric } from "../art";
import type { CapColors } from "../capColors";
import { CREAM } from "../capColors";
import { shade } from "../colorMath";
import { eyes, nose } from "./faceParts";

const ear = (colors: CapColors): Art => [
  outlined("M5 -29C10 -36 15 -39 20 -41 23 -33 24 -24 21 -15Z", colors.object),
  fill("M12.5 -29C14.5 -32 17 -34 19 -35 20 -30 20 -26 19 -21Z", colors.outline),
];

const face = (colors: CapColors): Art =>
  outlined(
    symmetric(-33, [
      [10, -33, 19, -29, 21, -19],
      [24, -12, 22, -4, 17, 1],
      [12, 8, 6, 10, 0, 10],
    ]),
    colors.object,
  );

const muzzle = (colors: CapColors): Art => [
  bothSides(fill("M0 -4C5 -7 13 -5 13 .5 13 6 5 7 0 5Z", CREAM)),
  fill(
    symmetric(1, [
      [5, 3],
      [5, 7, 3, 9, 0, 9],
    ]),
    CREAM,
  ),
  eyes(colors, { x: 10, y: -14.5, scale: 1.1 }),
  nose(colors, -5, 4.6),
];

export const cat: Drawing = (colors) => [bothSides(ear(colors)), face(colors), muzzle(colors)];

export const tiger: Drawing = (colors) => [
  bothSides(ear(colors)),
  face(colors),
  bothSides(
    fill(
      "M0 -33H3.4L0 -22ZM7 -32.5 13 -30.5 6.5 -23ZM22.6 -14 13 -11.5 22 -8.5ZM21.5 -5.5 13.5 -4 18 0Z",
      colors.outline,
    ),
  ),
  muzzle(colors),
];

export const lynx: Drawing = (colors) => [
  bothSides([
    ear(colors),
    outlined("M17 -39C19 -44 21 -47 24 -49 24 -44 23 -40 21 -36Z", colors.onCap),
  ]),
  outlined(
    symmetric(-33, [
      [10, -33, 19, -29, 21, -19],
      [25, -8],
      [21, -7],
      [24, 0],
      [17, 1],
      [12, 8, 6, 10, 0, 10],
    ]),
    colors.object,
  ),
  muzzle(colors),
];

export const lion: Drawing = (colors) => [
  outlined(
    "M0 -45 7 -40 14 -42 18 -36 25 -34 25 -27 31 -22 28 -15 31 -8 26 -3 25 4 18 5 14 11H-14L-18 5-25 4-26 -3-31 -8-28 -15-31 -22-25 -27-25 -34-18 -36-14 -42-7 -40Z",
    shade(colors.object, 0.42),
  ),
  face(colors),
  muzzle(colors),
];
