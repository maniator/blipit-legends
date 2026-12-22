import { colorDistance, lightnessOf } from "../pen/color";
import type { Palette } from "../pen/palette";
import { oval, type Pen } from "../pen/Pen";
import { drawLetter } from "./letter";

interface CapOptions {
  /** The middle of the band. */
  x: number;
  y: number;
  scale?: number;
  turn?: number;
  crown: string;
  brim: string;
  letter?: string;
}

const shadeOf = (colors: Palette, color: string): string => {
  if (color === colors.main) return colors.mainShade;
  if (color === colors.accent) return colors.accentShade;
  if (color === colors.cream) return colors.creamShade;
  return colors.ink;
};

const letterColor = (colors: Palette, crown: string, brim: string): string => {
  if (colorDistance(brim, crown) > 0.2) return brim;
  return lightnessOf(crown) > 0.6 ? colors.ink : colors.cream;
};

/** A ball cap seen from the front and a little from the side. */
export const drawCap = (pen: Pen, options: CapOptions): void => {
  const { x, y, scale, turn, crown, brim, letter = "" } = options;
  const { colors } = pen;
  pen.place({ x, y, scale, turn }, () => {
    const crownShape = "-21,5! -22,-8 -14,-20 0,-25 14,-20 21,-8 22,2! 2,-3";
    pen.outline(oval(-0.5, -25, 4, 2.4), brim);
    pen.outline(crownShape, crown);
    pen.inside(crownShape, () =>
      pen.fill("-26,8! -26,-30! -8,-26! -15,-12 -14,6!", shadeOf(colors, crown)),
    );
    if (!pen.small) pen.brush("0,-24 -5,-16 -7,-3", 1.6);
    const fill = letterColor(colors, crown, brim);
    drawLetter(pen, letter, { x: 5.5, y: -14.6, height: 12, fill });

    const brimShape = "-14,4! 2,-5 20,-6 35,3 37,9! 20,5 3,6 -13,9!";
    pen.outline(brimShape, brim);
    pen.inside(brimShape, () =>
      pen.fill("-14,12! -13,6! 3,2 20,1 38,8! 38,14!", shadeOf(colors, brim)),
    );
  });
};
