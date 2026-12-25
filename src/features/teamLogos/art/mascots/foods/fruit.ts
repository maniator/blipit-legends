import { mirrored } from "../pen/Pen";
import type { Food } from "./types";

export const banana: Food = {
  skin: "doughLight",
  face: { x: 2, y: -18, scale: 0.72 },
  arm: { x: 17, y: 12 },
  leg: { x: 6, y: 35 },
  top: { x: 3, y: -38 },
  stretchWhenSmall: 1.15,
  draw: (pen) => {
    const { colors } = pen;
    const fruit = "-9,-2! -14,-18 -9,-34 2,-43 11,-41 15,-32 16,-16 14,2!";
    pen.outline(fruit, colors.doughLight);
    pen.inside(fruit, () => pen.fill("-18,4! -18,-46! -2,-42 -7,-26 -8,-10 -4,4!", colors.dough));
    pen.outline("-6,-1! -16,-8 -26,-4 -31,8! -20,6 -12,14!", colors.mainLight);
    pen.outline("8,-1! 20,-8 29,-3 33,10! 22,6 14,14!", colors.mainLight);

    const peel = "-15,-2! -4,6 2,6! 8,5 17,-3! 19,14 12,32 2,42 -4,41! -5,37 -13,24 -16,10";
    pen.outline(peel, colors.main);
    pen.inside(peel, () => pen.fill("-20,-6! -6,2! -8,18 0,32 -2,46! -22,46!", colors.mainShade));
    pen.outline("-5,36! 1,41! -1,46! -8,43!", colors.ink);
    pen.brush("3,8 6,20 2,33", 2, colors.mainShade);
  },
};

export const lemon: Food = {
  skin: "main",
  face: { x: 0, y: 3, scale: 0.96 },
  arm: { x: 31, y: 6 },
  leg: { x: 10, y: 26 },
  top: { x: 0, y: -26 },
  draw: (pen) => {
    const { colors } = pen;
    const body =
      "0,-28 15,-24 25,-12 29,-7 37,-3 36,5 28,8 23,18 12,26 0,28 -12,26 -23,18 -28,8 -36,5 -37,-3 -29,-7 -25,-12 -15,-24";
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("-40,-32! -14,-32! -24,-10 -20,10 -4,24 10,32! -40,32!", colors.mainShade);
      pen.fill("13,-19 21,-12 23,-6 19,-8 13,-14", colors.mainLight);
    });
    pen.outline("2,-27! 6,-41 22,-43 32,-36! 24,-28 12,-26!", colors.accent);
    pen.brush("4,-28 14,-35 26,-36", 1.8);
  },
};

export const apple: Food = {
  skin: "main",
  face: { x: 0, y: 4, scale: 0.96 },
  arm: { x: 29, y: 5 },
  leg: { x: 10, y: 24 },
  top: { x: 0, y: -26 },
  draw: (pen) => {
    const { colors } = pen;
    pen.tube("0,-20 1,-29 6,-35", 3.6, colors.doughShade);
    pen.outline(
      "4,-26! 9,-38 22,-39 29,-33! 21,-24 11,-23!",
      colors.accent === colors.cream ? colors.mainLight : colors.accent,
    );

    const body = mirrored("0,-20 13,-26 26,-20 31,-5 26,14 14,26 0,23", 0);
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("-36,-30! -14,-30! -23,-14 -22,6 -10,24! -36,30!", colors.mainShade);
      pen.fill("16,-20 24,-14 26,-5 22,-7 19,-13", colors.mainLight);
    });
    pen.brush("-7,-19 0,-15 7,-19", 2.4);
  },
};

export const tomato: Food = {
  skin: "main",
  face: { x: 0, y: 5, scale: 0.96 },
  arm: { x: 29, y: 5 },
  leg: { x: 10, y: 24 },
  top: { x: 0, y: -26 },
  draw: (pen) => {
    const { colors } = pen;
    const body = mirrored("0,-19 12,-24 26,-18 31,-1 26,16 14,25 0,26", 0);
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("-36,-30! -14,-26! -23,-12 -23,6 -10,22 10,30! -36,30!", colors.mainShade);
      pen.fill("16,-17 23,-13 25,-5 22,-6 19,-11", colors.mainLight);
    });
    pen.outline(
      "0,-20! -4,-33! 5,-34! 4,-21! 13,-27! 11,-19! 22,-15! 9,-12! 5,-5! -1,-12! -9,-6! -9,-14! -21,-14! -10,-20! -12,-27!",
      colors.accent,
    );
  },
};
