import { drawMitt } from "../parts/gear";
import { colorDistance } from "../pen/color";
import { oval } from "../pen/Pen";
import type { Food } from "./types";

export const ball: Food = {
  skin: "cream",
  face: { x: 0, y: 3, scale: 1 },
  arm: { x: 28, y: 4 },
  leg: { x: 10, y: 26 },
  top: { x: 0, y: -17 },
  capScale: 1.12,
  draw: (pen) => {
    const { colors } = pen;
    const leather = oval(0, 0, 29);
    pen.outline(leather, colors.cream);

    const seam = colorDistance(colors.main, colors.cream) > 0.25 ? colors.main : colors.accent;
    pen.inside(leather, () => {
      pen.fill(
        "-34,-34! -14,-34! -24,-10 -20,12 0,24 24,22 40,6! 40,40! -34,40!",
        colors.creamShade,
      );
      for (const side of [1, -1]) {
        pen.place({ stretch: side }, () => {
          pen.line("31,-20 21,-8 20,10 30,24", pen.small ? 2.8 : 2, seam);
          for (const [x, y, turn] of [
            [25, -14, 30],
            [21.4, -6, 10],
            [20.4, 3, -4],
            [22, 12, -22],
            [26, 20, -36],
          ]) {
            if (!pen.small) {
              pen.place({ x, y, turn }, () => pen.line("-3.4,1.8 0,-1 3.4,1.8", 1.6, seam));
            }
          }
        });
      }
    });
  },
};

export const glove: Food = {
  skin: "dough",
  face: { x: -1, y: 4, scale: 0.94 },
  arm: { x: 27, y: 8 },
  leg: { x: 10, y: 29 },
  top: { x: -2, y: -30 },
  draw: (pen) => {
    const { colors } = pen;
    pen.place({ scale: 0.9 }, () =>
      drawMitt(pen, { leather: colors.dough, shade: colors.doughShade }),
    );
  },
};

export const plate: Food = {
  skin: "cream",
  face: { x: 0, y: -2, scale: 1 },
  arm: { x: 28, y: 2 },
  leg: { x: 11, y: 24 },
  top: { x: 0, y: -20 },
  capScale: 1.05,
  draw: (pen) => {
    const { colors } = pen;
    const base = "-27,-26! 27,-26! 28,8! 0,31! -28,8!";
    pen.outline(base, colors.cream);
    pen.inside(base, () =>
      pen.fill("-30,-30! -18,-30! -18,8! 0,23! 28,2! 30,40! -30,40!", colors.creamShade),
    );
    pen.fill("-23,-22! 23,-22! 23,-19! -23,-19!", colors.creamShade);
  },
};

/** The fat end of a bat. */
export const bat: Food = {
  skin: "dough",
  face: { x: 0, y: -13, scale: 0.86 },
  arm: { x: 15, y: 2 },
  leg: { x: 5, y: 32 },
  top: { x: 0, y: -29 },
  stretchWhenSmall: 1.15,
  capScale: 0.8,
  draw: (pen) => {
    const { colors } = pen;
    const barrel = "0,-41 12,-37 16,-24 14,0 9,18 6.4,30! -6.4,30! -9,18 -14,0 -16,-24 -12,-37";
    pen.outline(barrel, colors.dough);
    pen.inside(barrel, () => {
      pen.fill("-20,-44! -6,-44! -9,-20 -7,6 -3,32! -20,32!", colors.doughShade);
      pen.inked("-20,17! 20,17! 20,34! -20,34!", colors.accent);
      pen.line("-10,21 10,25", 1.6);
      pen.line("-10,26 10,30", 1.6);
    });
    pen.outline(oval(0, 31, 9, 3.6), colors.dough);
  },
};
