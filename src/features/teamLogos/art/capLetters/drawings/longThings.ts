import type { Drawing } from "../art";
import { bothSides, circle, fill, outlined } from "../art";
import { CREAM } from "../capColors";
import { contrast, mix, shade } from "../colorMath";

export const bat: Drawing = (colors) => [
  outlined(
    "M-7.6 -40C-7.6 -52 7.6 -52 7.6 -40 7.6 -18 3.6 4 3.2 40H-3.2C-3.6 4 -7.6 -18 -7.6 -40Z",
    colors.object,
  ),
  outlined("M-6 40H6V46H-6Z", colors.object),
];

export const sword: Drawing = (colors) => [
  outlined("M0 -52 6 -44V18H-6V-44Z", "#fff"),
  outlined("M-3.4 20H3.4V38H-3.4Z", colors.outline),
  outlined("M-17 15C-10 19 10 19 17 15V22C10 26-10 26-17 22Z", colors.object),
  outlined(circle(0, 41, 5), colors.object),
];

export const lance: Drawing = (colors) => [
  outlined("M0 -54 7 -34H-7Z", "#fff"),
  outlined("M-2.8 -34H2.8V46H-2.8Z", colors.object),
  outlined("M3 -32 26 -27 19 -21 26 -15 3 -12Z", shade(colors.object, 0.4)),
];

export const trident: Drawing = (colors) => [
  outlined("M-2.8 -30H2.8V48H-2.8Z", colors.object),
  outlined(
    "M0 -54 6 -42H3V-28H10V-38H7L13 -50 19 -38H16V-22H-16V-38H-19L-13 -50-7 -38H-10V-28H-3V-42H-6Z",
    colors.object,
  ),
];

export const hammer: Drawing = (colors) => [
  outlined("M-3.6 -30H3.6V48H-3.6Z", CREAM),
  outlined("M-18 -46H12C18 -46 21 -40 26 -30 20 -32 16 -28 12 -26H-18Z", colors.object),
  outlined("M-22 -48H-15V-24H-22Z", colors.object),
];

export const lightning: Drawing = (colors) => [
  outlined("M10 -52 -13 -6H-1L-9 18H-1L-10 52 15 8H4L13 -14H4L20 -52Z", colors.object),
];

export const pickaxe: Drawing = (colors) => [
  outlined("M-3.4 -38H3.4V48H-3.4Z", CREAM),
  outlined("M-32 -24C-22 -48 22 -48 32 -24 20 -36 10 -35 0 -35S-20 -36-32 -24Z", colors.object),
];

export const paddle: Drawing = (colors) => [
  outlined("M-2.8 -20H2.8V44H-2.8Z", CREAM),
  outlined("M0 -52C11 -52 10 -34 7 -20 5 -14-5 -14-7 -20-10 -34-11 -52 0 -52Z", colors.object),
  outlined("M-6 42H6V48H-6Z", colors.object),
];

export const arrow: Drawing = (colors) => [
  outlined("M-2.4 -34H2.4V46H-2.4Z", CREAM),
  outlined("M0 -54 11 -33 0 -38-11 -33Z", colors.object),
  outlined("M0 26 9 34V50L0 42-9 50V34Z", colors.object),
];

export const rocket: Drawing = (colors) => [
  outlined("M-6 32C-10 40-6 46 0 54 6 46 10 40 6 32Z", CREAM),
  fill("M-3 34C-5 40-3 43 0 48 3 43 5 40 3 34Z", mix(colors.object, "#e35205", 0.5)),
  bothSides(outlined("M8 6C18 12 20 24 18 35L7 28Z", shade(colors.object, 0.35))),
  outlined("M0 -50C14 -36 16 -8 9 32H-9C-16 -8-14 -36 0 -50Z", colors.object),
  fill(
    "M0 -50C7 -43 11 -34 12.2 -25H-12.2C-11 -34-7 -43 0 -50Z",
    contrast(colors.object, CREAM) < 1.25 ? shade(colors.object, 0.35) : "#fff",
  ),
  outlined(circle(0, -10, 5.4), "#fff"),
];

export const jetPlane: Drawing = (colors) => [
  outlined(
    "M0 -52C6 -44 7 -30 7 -20L34 8V17L7 9 6 30 16 40V46L0 42-16 46V40L-6 30-7 9-34 17V8L-7 -20C-7 -30-6 -44 0 -52Z",
    colors.object,
  ),
  fill("M0 -41C3 -37 4 -30 3.6 -25H-3.6C-4 -30-3 -37 0 -41Z", colors.outline),
];

export const pencil: Drawing = (colors) => [
  outlined("M-8 -36H8V34L0 52-8 34Z", colors.object),
  fill("M-8 34H8L0 52Z", CREAM),
  fill("M-3 45.4H3L0 52Z", colors.outline),
  outlined("M-8 -46C-8 -50 8 -50 8 -46V-34H-8Z", CREAM),
];
