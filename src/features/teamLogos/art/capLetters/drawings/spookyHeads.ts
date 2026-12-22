import type { Drawing } from "../art";
import { bothSides, circle, fill, line, outlined, symmetric } from "../art";
import { CREAM } from "../capColors";

export const ghost: Drawing = (colors) => [
  outlined(
    symmetric(-40, [
      [13, -40, 20, -30, 20, -18],
      [20, -6, 22, 0, 26, 6],
      [20, 10, 17, 4, 13, 9],
      [9, 14, 5, 6, 0, 11],
    ]),
    "#fff",
  ),
  bothSides(fill(circle(7.4, -20, 3.8, 5.6), colors.outline)),
  fill(circle(0, -7, 4, 5), colors.outline),
];

export const robot: Drawing = (colors) => [
  outlined("M-2 -40H2V-30H-2Z", CREAM),
  outlined(circle(0, -42, 4.6), CREAM),
  bothSides(outlined("M18 -22H25V-8H18Z", CREAM)),
  outlined(
    "M-15 -33H15Q21 -33 21 -27V3Q21 9 15 9H-15Q-21 9-21 3V-27Q-21 -33-15 -33Z",
    colors.object,
  ),
  fill(
    "M-11 -26H11Q16 -26 16 -21V-14Q16 -9 11 -9H-11Q-16 -9-16 -14V-21Q-16 -26-11 -26Z",
    colors.outline,
  ),
  bothSides(fill(circle(7.4, -17.5, 4.4), CREAM)),
  fill("M-11 -4H11V4H-11Z", colors.outline),
];

export const alien: Drawing = (colors) => [
  bothSides([line("M8 -34 14 -44", 3, colors.onCap), outlined(circle(15, -45, 4), CREAM)]),
  outlined(
    symmetric(-39, [
      [17, -39, 25, -28, 22, -16],
      [19, -3, 8, 9, 0, 9],
    ]),
    colors.object,
  ),
  bothSides(fill("M3 -11C4 -20 12 -25 19 -24 20 -15 12 -8 3 -11Z", colors.outline)),
];
