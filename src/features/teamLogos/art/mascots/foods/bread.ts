import { lightnessOf } from "../pen/color";
import { oval } from "../pen/Pen";
import type { Food } from "./types";

export const pretzel: Food = {
  skin: "main",
  face: { x: 0, y: -3, scale: 1.18 },
  arm: { x: 33, y: 2 },
  leg: { x: 13, y: 23 },
  top: { x: 0, y: -24 },
  mouthDrop: 17,
  mouthScale: 0.72,
  eyeGap: 11.4,
  draw: (pen) => {
    const { colors } = pen;
    const width = pen.small ? 11 : 10.4;
    pen.outline(oval(-14, -7, 11, 13), colors.cream, 0);
    pen.outline(oval(14, -7, 11, 13), colors.cream, 0);
    pen.outline(oval(0, 10, 8, 7), colors.ink, 0);
    pen.tube("-9,-2 -2,12 12,22 23,20", width, colors.main);
    pen.tube(
      "23,19 33,2 31,-17 17,-27 5,-20 0,-9 -5,-20 -17,-27 -31,-17 -33,2 -23,19",
      width,
      colors.main,
    );
    pen.tube("9,-2 2,12 -12,22 -23,20", width, colors.main);
    pen.tube("-23,20 -12,22", width, colors.main, 0);
    pen.tube("23,20 14,21.6", width, colors.main, 0);
    pen.line("-30,-13 -20,-23 -11,-21", 2.6, colors.mainLight);
    pen.line("13,-23 22,-22 30,-12", 2.6, colors.mainLight);
    if (!pen.small) {
      for (const [x, y] of [
        [-32, -2],
        [-27, 12],
        [31, -3],
        [27, 11],
        [-14, 21],
        [15, 20],
        [-24, -22],
        [25, -21],
      ]) {
        pen.place({ x, y, turn: x * 7 }, () =>
          pen.fill("-1.8,-1.8! 1.8,-1.8! 1.8,1.8! -1.8,1.8!", colors.cream),
        );
      }
    }
  },
};

export const biscuit: Food = {
  skin: "dough",
  face: { x: 0, y: 6, scale: 0.86 },
  arm: { x: 28, y: 4 },
  leg: { x: 10, y: 25 },
  top: { x: 0, y: -24 },
  capScale: 0.66,
  draw: (pen) => {
    const { colors } = pen;
    const body =
      "-27,-12 -29,-3! -26,1 -30,8! -27,13 -28,21 -16,26 0,27 17,26 28,21 27,12! 30,7 26,1! 29,-4 27,-12!";
    pen.outline(body, colors.dough);
    pen.inside(body, () => {
      pen.fill("-32,-16! -18,-16! -20,30! -32,30!", colors.doughShade);
      pen.brush("-28,2 -12,5 0,3 14,5 28,1", 2, colors.doughShade);
      pen.brush("-28,14 -12,17 4,15 28,12", 2, colors.doughShade);
    });
    pen.outline(
      "0,-31 16,-29 28,-21 29,-12 18,-7 0,-6 -18,-7 -29,-12 -28,-21 -16,-29",
      colors.doughLight,
    );
    pen.fill("-20,-24 -8,-28 -14,-22 -22,-16", colors.cream);
    pen.outline(
      "-17,-19 -4,-23 14,-21 24,-14 23,-3 19,2 16,-4 11,-8 8,-3 5,-8 -8,-10 -12,-4 -16,-10 -21,-13",
      colors.accent === colors.cream ? colors.main : colors.accent,
    );
  },
};

export const bagel: Food = {
  skin: "dough",
  face: { x: 0, y: -3, scale: 0.96 },
  arm: { x: 28, y: 5 },
  leg: { x: 10, y: 25 },
  top: { x: 0, y: -21 },
  capScale: 0.8,
  mouthInHole: true,
  draw: (pen) => {
    const { colors } = pen;
    const ring = oval(0, 0, 29.5, 27.5);
    pen.outline(ring, colors.dough);
    pen.inside(ring, () =>
      pen.fill("-34,-32! -16,-32! -24,-10 -18,12 0,21 32,8! 32,34! -34,34!", colors.doughShade),
    );
    if (!pen.small) {
      for (const [x, y, turn] of [
        [-16, -17, 30],
        [-3, -24, 80],
        [12, -21, -30],
        [22, -10, 60],
        [-24, -4, 100],
        [24, 6, 20],
        [-21, 11, -40],
        [14, 20, 60],
        [-8, 22, 10],
        [3, -17, 20],
      ]) {
        pen.place({ x, y, turn }, () => pen.fill(oval(0, 0, 2.4, 1.3), colors.cream));
      }
    }
    pen.outline("-29,3! -20,-1 -14,3! -17,14 -26,14!", colors.main, 0.9);
    pen.outline("29,3! 20,-1 14,3! 17,14 26,14!", colors.main, 0.9);
  },
};

export const cookie: Food = {
  skin: "dough",
  face: { x: 0, y: 2, scale: 0.98 },
  arm: { x: 28, y: 5 },
  leg: { x: 10, y: 26 },
  top: { x: 0, y: -20 },
  capScale: 0.92,
  draw: (pen) => {
    const { colors } = pen;
    const body =
      "2,-29 15,-25 25,-15! 21,-9 27,-5 30,4! 25,17 13,27 -2,29 -17,24 -27,12 -29,-3 -24,-17 -13,-26";
    pen.outline(body, colors.dough);
    pen.inside(body, () =>
      pen.fill("-34,-34! -14,-34! -23,-10 -17,12 0,23 30,10! 30,34! -34,34!", colors.doughShade),
    );
    for (const [x, y] of [
      [-17, -15],
      [1, -24],
      [16, -15],
      [22, 8],
      [-21, 8],
      [-8, 23],
      [12, 22],
    ]) {
      pen.inked(
        oval(x, y, 3.4, 3),
        lightnessOf(colors.main) < 0.6 ? colors.main : colors.accent,
        0.5,
      );
    }
  },
};
