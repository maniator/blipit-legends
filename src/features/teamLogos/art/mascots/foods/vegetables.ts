import { mirrored, oval } from "../pen/Pen";
import type { Food } from "./types";

export const pickle: Food = {
  skin: "main",
  face: { x: 1, y: -11, scale: 0.92 },
  arm: { x: 16, y: 4 },
  leg: { x: 7, y: 34 },
  top: { x: 1, y: -31 },
  stretchWhenSmall: 1.25,
  draw: (pen) => {
    const { colors } = pen;
    const body = "-3,-37 9,-34 17,-22 17,-4 19,14 13,31 0,38 -13,33 -18,18 -15,2 -17,-16 -14,-30";
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("-24,-40! -8,-38! -12,-20 -9,0 -12,20 -4,40! -26,40!", colors.mainShade);
      if (!pen.small) {
        for (const [x, y] of [
          [10, -27],
          [1, -32],
          [-7, 22],
          [9, 20],
          [2, 30],
          [-11, -20],
          [14, 8],
        ]) {
          pen.fill(oval(x, y, 2.3, 1.9), colors.mainLight);
          pen.line(`${x - 2},${y + 1.7} ${x},${y + 2.5} ${x + 2},${y + 1.7}`, 1, colors.mainShade);
        }
      }
    });
  },
};

export const corn: Food = {
  skin: "main",
  face: { x: 0, y: -15, scale: 0.86 },
  arm: { x: 24, y: 8 },
  leg: { x: 7, y: 34 },
  top: { x: 0, y: -36 },
  stretchWhenSmall: 1.12,
  draw: (pen) => {
    const { colors } = pen;
    const cob = "0,-41 10,-36 16,-22 17,0 14,24 0,34 -14,24 -17,0 -16,-22 -10,-36";
    pen.outline(cob, colors.main);
    pen.inside(cob, () => {
      pen.fill("-22,-46! -5,-42! -9,-20 -8,40! -22,40!", colors.mainShade);
      if (!pen.small) {
        for (const x of [-10, 0, 10]) {
          pen.line(`${x * 0.5},-42 ${x},-20 ${x},30`, 1.1, colors.mainShade);
        }
        for (let y = -34; y < 30; y += 7) {
          pen.line(`-18,${y} 0,${y + 1.6} 18,${y}`, 1.1, colors.mainShade);
        }
      }
    });
    for (const side of [-1, 1]) {
      pen.place({ stretch: side }, () => {
        const husk = "0,38! 3,20 14,6 20,-12! 27,4 25,24 14,36";
        pen.outline(husk, colors.accent);
        pen.brush("8,33 17,20 20,3", 2, colors.accentShade);
      });
    }
  },
};

export const pumpkin: Food = {
  skin: "main",
  face: { x: 0, y: 3, scale: 1 },
  arm: { x: 30, y: 5 },
  leg: { x: 10, y: 24 },
  top: { x: 0, y: -26 },
  draw: (pen) => {
    const { colors } = pen;
    pen.outline("-4,-22! -5,-32 -12,-36! -4,-41! 5,-33 6,-22!", colors.accent);

    const body = mirrored("0,-22 10,-25 24,-21 32,-6 31,11 22,24 9,26 0,24", 0);
    pen.outline(body, colors.main);
    pen.inside(body, () => {
      pen.fill("-36,-30! -16,-30! -26,-6 -20,16 -10,30! -36,30!", colors.mainShade);
      for (const side of [-1, 1]) {
        pen.line(
          `${side * 8},-24 ${side * 15},-14 ${side * 17},0 ${side * 15},16 ${side * 8},26`,
          1.8,
          colors.mainShade,
        );
      }
    });
  },
};

export const potato: Food = {
  skin: "dough",
  face: { x: 1, y: 2, scale: 0.98 },
  arm: { x: 27, y: 6 },
  leg: { x: 10, y: 27 },
  top: { x: 3, y: -20 },
  capScale: 0.94,
  draw: (pen) => {
    const { colors } = pen;
    const body = "-4,-31 12,-30 24,-19 26,-2 30,12 22,26 4,30 -14,28 -28,18 -28,2 -22,-10 -18,-24";
    pen.outline(body, colors.dough);
    pen.inside(body, () => {
      pen.fill("-34,-36! -10,-36! -13,-16 -19,2 -12,20 4,34! -34,34!", colors.doughShade);
      if (!pen.small) {
        for (const [x, y] of [
          [18, -14],
          [21, 10],
          [-20, 12],
          [10, 24],
          [-8, -25],
        ]) {
          pen.brush(`${x - 2.6},${y} ${x},${y + 1.6} ${x + 2.6},${y}`, 1.6, colors.doughShade);
        }
      }
    });
  },
};

export const peanut: Food = {
  skin: "dough",
  face: { x: 0, y: -13, scale: 0.86 },
  arm: { x: 18, y: 8 },
  leg: { x: 8, y: 34 },
  top: { x: 0, y: -28 },
  stretchWhenSmall: 1.1,
  capScale: 0.82,
  draw: (pen) => {
    const { colors } = pen;
    const body =
      "0,-38 14,-34 20,-21 17,-8 14,-1 20,9 22,22 14,35 0,39 -14,35 -22,22 -20,9 -14,-1 -17,-8 -20,-21 -14,-34";
    pen.outline(body, colors.dough);
    pen.inside(body, () => {
      pen.fill("-26,-42! -8,-42! -13,-20 -8,0 -13,20 -6,42! -26,42!", colors.doughShade);
      if (!pen.small) {
        for (const [x, y] of [
          [12, 8],
          [4, 14],
          [14, 20],
          [-4, 24],
          [6, 28],
          [-10, 14],
          [-12, 32],
          [12, -30],
        ]) {
          pen.line(`${x},${y - 1.6} ${x},${y + 1.6}`, 1.8, colors.doughShade);
        }
      }
    });
  },
};
