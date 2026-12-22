import type { Drawing } from "../art";
import { bothSides, circle, fill, line, outlined, symmetric } from "../art";
import { CREAM } from "../capColors";
import { shade, tint } from "../colorMath";

export const ballCap: Drawing = (colors) => [
  outlined("M-23 4C-24 -18 -12 -29 1 -29S24 -18 23 1C8 -4 -8 -2 -23 4Z", colors.object),
  outlined(circle(1, -29.5, 4, 2.8), CREAM),
  outlined(
    "M-14 1C2 -10 30 -8 41 5 43 9 39 11 35 9 22 3 4 3 -11 8-16 9-18 5-14 1Z",
    shade(colors.object, 0.35),
  ),
];

export const rangerHat: Drawing = (colors) => [
  outlined(
    "M-17 0C-16 -18 -14 -30 -7 -30-4 -30-2 -27 0 -27S4 -30 7 -30C14 -30 16 -18 17 0Z",
    colors.object,
  ),
  fill("M-17 -10C-6 -6 6 -6 17 -10L17.4 -1H-17.4Z", colors.outline),
  outlined("M-34 -1C-30 -8 -20 -4 0 -4S30 -8 34 -1C26 9 -26 9 -34 -1Z", colors.object),
];

export const admiralHat: Drawing = (colors) => [
  outlined("M-33 2C-26 -8 -20 -28 0 -29 20 -28 26 -8 33 2 20 9 -20 9 -33 2Z", colors.object),
  line("M-28 0C-22 -8 -17 -22 0 -23 17 -22 22 -8 28 0", 2.4, colors.onObject),
  fill("M0 -17 2.8 -10H10L4.4 -5.6 6.6 1.6 0 -2.6-6.6 1.6-4.4 -5.6-10 -10H-2.8Z", colors.onObject),
];

export const pirateHat: Drawing = (colors) => [
  outlined(
    "M-35 1C-32 -10 -22 -10 -16 -22-10 -33 10 -33 16 -22 22 -10 32 -10 35 1 20 10-20 10-35 1Z",
    colors.object,
  ),
  fill(circle(0, -13, 7.6, 7) + "M-4.4 -9H4.4V-2H-4.4Z", colors.onObject),
  bothSides(fill(circle(2.9, -12.6, 2), colors.creamObject ? CREAM : colors.outline)),
  line("M-12 -2 12 3M12 -2-12 3", 2.6, colors.onObject),
];

export const pilotCap: Drawing = (colors) => [
  outlined("M-23 8C-25 -20 -13 -31 0 -31S25 -20 23 8C16 2 -16 2 -23 8Z", colors.object),
  outlined("M-24 -9H24V-3H-24Z", colors.outline),
  bothSides(outlined("M1 -11C1 -18 19 -19 20 -9 21 1 14 3 8 2 3 1 1 -3 1 -11Z", CREAM)),
];

export const spaceHelmet: Drawing = (colors) => [
  outlined(
    symmetric(-39, [
      [16, -39, 25, -29, 25, -14],
      [25, 2, 14, 9, 0, 9],
    ]),
    "#fff",
  ),
  outlined("M-27 -20H-21V-7H-27ZM21 -20H27V-7H21Z", colors.object),
  fill("M-18 -17C-18 -33 18 -33 18 -17S-18 -1 -18 -17Z", colors.outline),
  fill(
    "M-15 -17C-15 -29 15 -29 15 -17S-15 -5 -15 -17Z",
    colors.creamObject ? tint(colors.outline, 0.4) : colors.object,
  ),
  fill("M-11 -18C-10 -24 -5 -25 -1 -25-5 -22-7 -19-8 -15Z", "#fff"),
];

export const minerHelmet: Drawing = (colors) => [
  outlined("M-23 2C-23 -18 -12 -28 0 -28S23 -18 23 2Z", colors.object),
  outlined("M-5 -30H5V2H-5Z", shade(colors.object, 0.25)),
  outlined("M-29 1C-20 -4 20 -4 29 1L27 7H-27Z", colors.object),
  outlined(circle(0, -13, 8.6), CREAM),
];

export const cowboyHat: Drawing = (colors) => [
  outlined(
    "M-17 1C-20 -16-18 -30-9 -29-5 -28-3 -25 0 -25S5 -28 9 -29C18 -30 20 -16 17 1Z",
    colors.object,
  ),
  fill("M-18 -9C-6 -5 6 -5 18 -9L17.4 0H-17.4Z", colors.outline),
  outlined("M-37 -13C-30 -3 -18 -4 0 -4S30 -3 37 -13C36 6 18 9 0 9S-36 6-37 -13Z", colors.object),
];

export const wizardHat: Drawing = (colors) => [
  outlined(
    "M-18 1C-13 -14 -10 -28 2 -44 6 -42 12 -40 15 -34 9 -35 7 -34 8 -28 11 -16 15 -8 18 1Z",
    colors.object,
  ),
  outlined("M-32 1C-20 -6 20 -6 32 1 20 10-20 10-32 1Z", colors.object),
  fill("M0 -22 2 -17H7L3 -13.6 4.6 -8.4 0 -11.4-4.6 -8.4-3 -13.6-7 -17H-2Z", colors.onObject),
];

export const chefHat: Drawing = (colors) => [
  outlined("M-17 7V-9C-31 -12-28 -31-14 -28-10 -40 10 -40 14 -28 28 -31 31 -12 17 -9V7Z", "#fff"),
  line("M-17 -1H17", 2, colors.outline),
];
