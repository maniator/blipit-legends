import { mirrored, oval } from "../pen/Pen";
import type { Food } from "./types";

export const taco: Food = {
  skin: "main",
  face: { x: -3, y: 2, scale: 0.95 },
  arm: { x: 31, y: 8 },
  leg: { x: 10, y: 23 },
  top: { x: -2, y: -32 },
  draw: (pen) => {
    const { colors } = pen;
    const back = "-34,12! -30,-12 -16,-29 4,-34 22,-27 34,-10 37,12!";
    pen.outline(back, colors.mainShade);
    pen.outline(
      "-34,2 -36,-7 -29,-10 -31,-19 -22,-20 -21,-29 -12,-27 -8,-35 0,-30 7,-36 13,-28 21,-29 23,-20 31,-18 29,-9 36,-5 33,6",
      colors.accent,
    );
    for (const [x, y] of [
      [-22, -15],
      [2, -26],
      [24, -11],
    ]) {
      pen.inked(oval(x, y, 5.4), colors.tongue, 0.8);
    }
    for (const onion of ["-13,-20 -11,-29", "12,-20 15,-28"]) {
      pen.tube(onion, 3.4, colors.cream, 0.7);
    }

    const shell = "-37,20! -36,0 -25,-16 -4,-22 17,-16 29,0 31,20! 27,24! -33,24!";
    pen.outline(shell, colors.main);
    pen.inside(shell, () => {
      pen.fill("-40,28! -40,-24! -12,-24! -25,-8 -29,8 -26,28!", colors.mainShade);
      if (!pen.small) {
        for (const [x, y] of [
          [18, -8],
          [23, 4],
          [-14, -14],
          [25, 16],
          [-25, 14],
        ]) {
          pen.fill(oval(x, y, 1.6), colors.mainShade);
        }
      }
    });
  },
};

export const hotdog: Food = {
  skin: "main",
  face: { x: 0, y: -13, scale: 0.78 },
  arm: { x: 21, y: 5 },
  leg: { x: 7, y: 34 },
  top: { x: 0, y: -36 },
  stretchWhenSmall: 1.2,
  draw: (pen) => {
    const { colors } = pen;
    const bun = "-8,-32 8,-34 20,-26 23,-4 21,20 12,32 -6,33 -19,27 -23,4 -20,-22";
    pen.outline(bun, colors.dough);
    pen.inside(bun, () => pen.fill("-26,-38! -14,-38! -16,0 -13,38! -26,38!", colors.doughShade));

    const sausage = "0,-42 10,-39 14,-28 13,0 13,28 9,38 0,41 -9,38 -13,28 -14,0 -14,-28 -10,-39";
    pen.outline(sausage, colors.main);
    pen.inside(sausage, () =>
      pen.fill("-18,-46! -5,-46! -8,-20 -7,20 -3,46! -18,46!", colors.mainShade),
    );
    pen.tube("-6,12 7,15 -6,20 7,24 -5,29 4,33", 3.6, colors.accent);
  },
};

export const burger: Food = {
  skin: "main",
  face: { x: 0, y: -7, scale: 0.92 },
  arm: { x: 30, y: 8 },
  leg: { x: 10, y: 25 },
  top: { x: 0, y: -29 },
  draw: (pen) => {
    const { colors } = pen;
    pen.outline(mirrored("0,8 27,8 31,13! 28,24 18,27 0,27", 0), colors.dough);
    pen.outline(mirrored("0,3 29,3 32,8 29,13 0,14", 0), colors.doughShade);
    pen.outline(
      "-33,4 -28,-3 0,-4 28,-3 33,4 26,10 19,5 12,11 5,6 -3,11 -11,5 -18,10 -26,6",
      colors.accent,
    );

    const topBun = mirrored("0,-32 17,-29 29,-18 32,-3! 28,1 0,2", 0);
    pen.outline(topBun, colors.main);
    pen.inside(topBun, () => pen.fill("-36,-36! -12,-36! -24,-18 -24,6! -36,6!", colors.mainShade));
    if (!pen.small) {
      for (const [x, y, turn] of [
        [-14, -23, -30],
        [1, -27, 10],
        [16, -23, 40],
        [24, -14, 60],
        [-24, -12, -50],
      ]) {
        pen.place({ x, y, turn }, () => pen.fill(oval(0, 0, 2.2, 1.4), colors.cream));
      }
    }
  },
};

export const pizza: Food = {
  skin: "main",
  face: { x: 0, y: 3, scale: 0.78 },
  arm: { x: 20, y: 6 },
  leg: { x: 5, y: 28 },
  top: { x: 0, y: -29 },
  draw: (pen) => {
    const { colors } = pen;
    const slice = "-30,-16! 0,-22 30,-16! 20,8 3,35! 0,37 -3,35! -20,8";
    pen.outline(slice, colors.main);
    pen.inside(slice, () => {
      pen.fill("-34,-20! -20,-20! -12,6 2,40! -34,40!", colors.mainShade);
      for (const [x, y] of [
        [-17, -9],
        [19, -9],
        [1, 24],
      ]) {
        pen.inked(oval(x, y, 5), colors.accent, 0.8);
      }
    });
    pen.outline("14,2! 20,1! 19,14 16,20 13,14", colors.main);
    pen.outline(
      "-34,-17 -31,-26 -14,-31 0,-32 14,-31 31,-26 34,-17 28,-13 12,-18 0,-19 -12,-18 -28,-13",
      colors.dough,
    );
    pen.fill("-31,-19 -28,-24 -12,-28 0,-29 -12,-24", colors.doughLight);
  },
};
