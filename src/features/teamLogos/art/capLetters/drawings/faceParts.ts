import type { Art, Spot } from "../art";
import { bothSides, fill, outlined, place } from "../art";
import type { CapColors } from "../capColors";

/* Heads are drawn around the point where the chin rests on the letter, about 40 wide and tall. */

/** Slanted eyes. The spot is for the right one. */
export const eyes = (colors: CapColors, spot: Spot): Art =>
  bothSides(
    place(spot, fill("M-4.6 .6 5 -4.6C5.6 1 3 4.4 -.6 4.2-3 4-4.4 2.6-4.6 .6Z", colors.outline)),
  );

export const nose = (colors: CapColors, y: number, halfWidth: number): Art =>
  fill(
    `M${-halfWidth} ${y}C${-halfWidth} ${y - 2.6} ${halfWidth} ${y - 2.6} ${halfWidth} ${y}C${halfWidth} ${y + 2} 1.6 ${y + 3.6} 0 ${y + 3.6}S${-halfWidth} ${y + 2} ${-halfWidth} ${y}Z`,
    colors.outline,
  );

export const paw = (colors: CapColors): Art =>
  outlined(
    "M-5 -4C-5 -8 5 -8 5 -4V3C5 7 1.8 7 1.6 4.4 1.4 7 -1.6 7 -1.7 4.4-2 7-5 7-5 3Z",
    colors.object,
  );

export const wing = (colors: CapColors): Art =>
  outlined(
    "M0 24C10 20 14 12 18 6 24 4 27 0 28 -5 33 -8 35 -13 35 -18 39 -22 40 -28 39 -36 26 -24 10 -22 0 -10Z",
    colors.object,
  );
